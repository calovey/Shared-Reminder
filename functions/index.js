/**
 * Push notifications for timed reminders.
 *
 * Every minute, finds reminders (workspaces/{code}/reminders/{id}) whose time has
 * come (remindAt <= now) and that were not sent yet (notified == false), and sends
 * them to the list's members, on every device with a token in
 * users/{uid}/fcmTokens/{token}.
 *
 * Needs a composite index: collection group "reminders", notified ASC + remindAt ASC.
 */
const { onSchedule } = require('firebase-functions/v2/scheduler');
const logger = require('firebase-functions/logger');
const { initializeApp } = require('firebase-admin/app');
const { getFirestore, Timestamp } = require('firebase-admin/firestore');
const { getMessaging } = require('firebase-admin/messaging');

initializeApp();
const db = getFirestore();

/** Send errors that mean a token will never work again, so its document is deleted. */
const DEAD_TOKEN_ERRORS = new Set([
    'messaging/registration-token-not-registered',
    'messaging/invalid-registration-token',
]);

exports.sendDueReminders = onSchedule(
    {
        schedule: 'every 1 minutes',
        region: 'europe-west1',
        timeoutSeconds: 60,
        memory: '256MiB',
        maxInstances: 1, // runs never overlap
        retryCount: 0, // a failed run is simply picked up by the next one
    },
    async () => {
        const due = await db
            .collectionGroup('reminders')
            .where('notified', '==', false)
            .where('remindAt', '<=', Timestamp.now())
            .limit(100)
            .get();

        if (due.empty) return;

        const cache = new RunCache();

        for (const snap of due.docs) {
            try {
                await sendReminder(snap, cache);
            } catch (err) {
                logger.error('Sending reminder failed', { path: snap.ref.path, error: String(err) });
            }
        }
    },
);

async function sendReminder(snap, cache) {
    const workspaceRef = snap.ref.parent.parent;
    if (!workspaceRef || workspaceRef.parent.id !== 'workspaces') return;

    // Claim the reminder before sending, so it is sent at most once. The write fails
    // if the reminder was edited or deleted after the query (for example its time was
    // moved): it is then skipped here, and the next run sees the new version.
    try {
        await snap.ref.update({ notified: true }, { lastUpdateTime: snap.updateTime });
    } catch {
        return;
    }

    const reminder = snap.data();
    if (reminder.completed) return;

    const code = workspaceRef.id;
    const members = await cache.members(code);
    let sent = 0;

    await Promise.all(
        members.map(async (uid) => {
            // Each member sees the list under their own name; members who removed
            // the list from their sidebar are left out.
            const listName = await cache.listName(uid, code);
            if (listName === null) return;

            const tokens = await cache.tokens(uid);
            if (tokens.length === 0) return;

            const response = await getMessaging().sendEachForMulticast({
                tokens: tokens.map((t) => t.id),
                // Data-only: firebase-messaging-sw.js shows the notification itself,
                // and the open app shows it as a toast.
                data: {
                    title: listName,
                    body: String(reminder.text ?? '').slice(0, 500),
                    link: `/app/reminders/${code}`,
                    // The time is part of the tag: with the same tag the browser silently
                    // replaces the earlier notification, so a reminder whose time was
                    // changed would show up again without any alert.
                    tag: `reminder-${snap.id}-${reminder.remindAt?.toMillis?.() ?? ''}`,
                },
                webpush: {
                    // high: delivered right away, also on phones in battery saver.
                    // TTL: a device that is offline still gets it within 12 hours.
                    headers: { Urgency: 'high', TTL: String(12 * 60 * 60) },
                },
            });

            sent += response.successCount;

            const errors = response.responses.filter((r) => !r.success).map((r) => r.error?.code);
            if (errors.length > 0) {
                logger.warn('Some devices did not get the reminder', { path: snap.ref.path, uid, errors });
            }

            await Promise.all(
                response.responses.map((result, i) => {
                    if (result.success || !DEAD_TOKEN_ERRORS.has(result.error?.code)) return null;
                    cache.forgetToken(uid, tokens[i].id);
                    return tokens[i].ref.delete();
                }),
            );
        }),
    );

    logger.info('Reminder sent', { path: snap.ref.path, devices: sent });
}

/** Reads shared by the reminders of one run (several reminders can be in the same list). */
class RunCache {
    constructor() {
        this.workspaces = new Map();
        this.users = new Map();
        this.userTokens = new Map();
    }

    async members(code) {
        if (!this.workspaces.has(code)) {
            this.workspaces.set(code, db.doc(`workspaces/${code}`).get());
        }
        const snap = await this.workspaces.get(code);
        return snap.get('members') ?? [];
    }

    /** The member's name for the list (the code if unnamed), or null if it is not in their sidebar. */
    async listName(uid, code) {
        if (!this.users.has(uid)) {
            this.users.set(uid, db.doc(`users/${uid}`).get());
        }
        const user = (await this.users.get(uid)).data();
        if (!user) return null;

        const list = user.workspaces;
        if (!Array.isArray(list)) {
            // Older profile without a list yet: only the active workspace counts.
            return user.activeWorkspaceCode === code ? code : null;
        }

        const entry = list.find((w) => w.code === code);
        if (!entry) return null;
        return entry.name?.trim() || code;
    }

    async tokens(uid) {
        if (!this.userTokens.has(uid)) {
            this.userTokens.set(
                uid,
                db.collection(`users/${uid}/fcmTokens`).get().then((s) => s.docs),
            );
        }
        return this.userTokens.get(uid);
    }

    forgetToken(uid, token) {
        const current = this.userTokens.get(uid);
        if (current) {
            this.userTokens.set(uid, current.then((docs) => docs.filter((d) => d.id !== token)));
        }
    }
}
