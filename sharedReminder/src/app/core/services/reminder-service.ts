import { inject, Injectable } from '@angular/core';
import { Auth } from '@angular/fire/auth';
import { collectionData } from '@angular/fire/firestore';
import { Observable } from 'rxjs';
import { FIRESTORE } from '../firestore';
import { Reminder } from '../models/reminder-model';
import {
    addDoc,
    collection,
    deleteDoc,
    doc,
    orderBy,
    query,
    serverTimestamp,
    Timestamp,
    updateDoc
} from 'firebase/firestore';

@Injectable({ providedIn: 'root' })
export class ReminderService {
    private readonly _firestore = inject(FIRESTORE);
    private readonly _auth = inject(Auth);

    private getCollection(workspaceCode: string) {
        return collection(this._firestore, `workspaces/${workspaceCode}/reminders`);
    }

    getReminders(workspaceCode: string): Observable<Reminder[]> {
        const remindersRef = this.getCollection(workspaceCode);
        const q = query(remindersRef, orderBy('createdAt', 'desc'));

        return collectionData(q, { idField: 'id' }) as Observable<Reminder[]>;
    }

    /**
     * remindAt is optional: reminders without a time are saved without the field.
     * notified: false marks a timed reminder as "not sent yet" for the push Cloud Function.
     */
    async addReminder(workspaceCode: string, text: string, remindAt: Date | null = null) {
        const user = await this.requireAuth();
        const remindersRef = this.getCollection(workspaceCode);

        await addDoc(remindersRef, {
            text,
            completed: false,
            createdAt: serverTimestamp(),
            createdBy: user.uid,
            ...(remindAt ? { remindAt: Timestamp.fromDate(remindAt), notified: false } : {})
        });
    }

    /** Sets, changes or (with null) clears a reminder's time. */
    async setReminderTime(workspaceCode: string, reminderId: string, remindAt: Date | null) {
        await this.requireAuth();

        const reminderDoc = doc(
            this._firestore,
            `workspaces/${workspaceCode}/reminders/${reminderId}`
        );

        await updateDoc(reminderDoc, {
            remindAt: remindAt ? Timestamp.fromDate(remindAt) : null,
            // New or changed time: send the notification again at the new time.
            notified: false
        });
    }

    async toggleComplete(workspaceCode: string, reminder: Reminder) {
        if (!reminder.id) return;

        await this.requireAuth();

        const reminderDoc = doc(
            this._firestore,
            `workspaces/${workspaceCode}/reminders/${reminder.id}`
        );

        await updateDoc(reminderDoc, { completed: !reminder.completed });
    }

    async deleteReminder(workspaceCode: string, reminderId: string) {
        await this.requireAuth();

        const reminderDoc = doc(
            this._firestore,
            `workspaces/${workspaceCode}/reminders/${reminderId}`
        );

        await deleteDoc(reminderDoc);
    }

    private async requireAuth() {
        await this._auth.authStateReady();

        const user = this._auth.currentUser;
        if (!user) {
            throw new Error('User not authenticated');
        }

        await user.getIdToken();
        return user;
    }
}
