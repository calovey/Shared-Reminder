import { inject, Injectable } from '@angular/core';
import { Auth } from '@angular/fire/auth';
import {
    arrayUnion,
    doc,
    getDoc,
    serverTimestamp,
    setDoc,
    updateDoc
} from 'firebase/firestore';
import { BehaviorSubject } from 'rxjs';
import { FIRESTORE } from '../firestore';

/** One entry in the user's sidebar: a workspace they created or joined with a code. */
export interface WorkspaceEntry {
    code: string;
    /** Name the user gave this list; empty means "show the code". */
    name: string;
}

interface UserProfileDoc {
    activeWorkspaceCode?: string | null;
    workspaces?: WorkspaceEntry[];
}

interface WorkspaceDoc {
    createdBy?: string;
    members?: string[];
}

export type JoinWorkspaceError = 'INVALID_CODE' | 'NOT_FOUND';

export class WorkspaceJoinError extends Error {
    constructor(public readonly reason: JoinWorkspaceError) {
        super(reason);
    }
}

export interface JoinResult {
    code: string;
    /** True when the code was already in the user's list (we only switched to it). */
    alreadyInList: boolean;
}

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const WORKSPACE_CODE_PATTERN = /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/;
const MAX_NAME_LENGTH = 40;

/**
 * The user's workspaces live in their own profile (users/{uid}.workspaces),
 * because Firestore rules do not allow listing the workspaces collection.
 */
@Injectable({ providedIn: 'root' })
export class WorkspaceService {
    private readonly workspacesSubject = new BehaviorSubject<WorkspaceEntry[]>([]);
    private readonly activeWorkspaceCodeSubject = new BehaviorSubject<string | null>(null);

    /** The user's workspaces, in sidebar order. */
    readonly workspaces$ = this.workspacesSubject.asObservable();

    /** The workspace currently shown in the reminder list. */
    readonly activeWorkspaceCode$ = this.activeWorkspaceCodeSubject.asObservable();

    private loadedForUid: string | null = null;
    private loading: Promise<void> | null = null;

    private readonly _firestore = inject(FIRESTORE);
    private readonly _auth = inject(Auth);

    constructor() {
        // Forget the previous user's lists on logout / account switch.
        this._auth.onAuthStateChanged((user) => {
            if ((user?.uid ?? null) !== this.loadedForUid) {
                this.loadedForUid = null;
                this.loading = null;
                this.workspacesSubject.next([]);
                this.activeWorkspaceCodeSubject.next(null);
            }
        });
    }

    get workspaces(): WorkspaceEntry[] {
        return this.workspacesSubject.value;
    }

    get activeWorkspaceCode(): string | null {
        return this.activeWorkspaceCodeSubject.value;
    }

    hasWorkspace(code: string): boolean {
        return this.workspaces.some((w) => w.code === code);
    }

    /** Loads the user's list once per login (creates a first list for new users). */
    async ensureLoaded(): Promise<void> {
        const user = await this.waitForAuth();

        if (this.loadedForUid === user.uid) return;

        if (!this.loading) {
            this.loading = this.loadForUser(user.uid).finally(() => {
                this.loading = null;
            });
        }

        await this.loading;
    }

    /** Returns the workspace to show: the active one, else the first in the list. */
    async getOrCreateWorkspace(): Promise<string> {
        await this.ensureLoaded();

        const active = this.activeWorkspaceCode;
        if (active && this.hasWorkspace(active)) return active;

        const first = this.workspaces[0]?.code;
        if (first) {
            await this.setActiveWorkspace(first);
            return first;
        }

        return await this.createWorkspace();
    }

    async setActiveWorkspace(code: string) {
        if (this.activeWorkspaceCode === code) return;

        const user = await this.waitForAuth();
        await this.saveProfile(user.uid, { activeWorkspaceCode: code });
        this.activeWorkspaceCodeSubject.next(code);
    }

    async clearActiveWorkspace() {
        const user = await this.waitForAuth();
        await this.saveProfile(user.uid, { activeWorkspaceCode: null });
        this.activeWorkspaceCodeSubject.next(null);
    }

    normalizeCode(code: string): string {
        return code.replace(/\s+/g, '').toUpperCase();
    }

    isValidCode(code: string): boolean {
        return WORKSPACE_CODE_PATTERN.test(this.normalizeCode(code));
    }

    generateWorkspaceCode(length: number = 6): string {
        let result = '';
        const array = new Uint32Array(length);
        crypto.getRandomValues(array);

        for (let i = 0; i < length; i++) {
            result += CODE_CHARS[array[i] % CODE_CHARS.length];
        }

        return result;
    }

    async workspaceExists(code: string): Promise<boolean> {
        const ref = doc(this._firestore, `workspaces/${code}`);
        const snap = await getDoc(ref);
        return snap.exists();
    }

    /** Creates a new, empty workspace, adds it to the sidebar and makes it active. */
    async createWorkspace(name = ''): Promise<string> {
        const user = await this.waitForAuth();
        const uid = user.uid;

        await this.ensureUserProfile(user.uid, user.email, user.displayName);
        await user.getIdToken();

        for (let i = 0; i < 5; i++) {
            const code = this.generateWorkspaceCode(6);
            const ref = doc(this._firestore, `workspaces/${code}`);
            const snap = await getDoc(ref);

            if (snap.exists()) continue;

            await setDoc(ref, {
                createdAt: serverTimestamp(),
                createdBy: uid,
                members: [uid]
            });

            await this.addToList(uid, { code, name: this.cleanName(name) }, true);
            return code;
        }

        throw new Error('Workspace code could not be generated.');
    }

    /**
     * Joins someone's workspace by code and adds it to the sidebar.
     * If the code is already in the list, it just switches to it.
     */
    async joinWorkspace(code: string, name = ''): Promise<JoinResult> {
        const cleaned = this.normalizeCode(code);

        if (!WORKSPACE_CODE_PATTERN.test(cleaned)) {
            throw new WorkspaceJoinError('INVALID_CODE');
        }

        await this.ensureLoaded();
        const user = await this.waitForAuth();

        if (this.hasWorkspace(cleaned)) {
            await this.setActiveWorkspace(cleaned);
            return { code: cleaned, alreadyInList: true };
        }

        const ref = doc(this._firestore, `workspaces/${cleaned}`);
        const snap = await getDoc(ref);

        if (!snap.exists()) {
            throw new WorkspaceJoinError('NOT_FOUND');
        }

        const members = (snap.data() as WorkspaceDoc).members ?? [];

        // Firestore rules reject a no-op members update, so only add if missing
        // (e.g. the user removed it from the sidebar earlier and is coming back).
        if (!members.includes(user.uid)) {
            await updateDoc(ref, {
                members: arrayUnion(user.uid)
            });
        }

        await this.addToList(user.uid, { code: cleaned, name: this.cleanName(name) }, true);
        return { code: cleaned, alreadyInList: false };
    }

    /**
     * Sets the name shown in this user's sidebar (empty name = show the code).
     * Names are personal: each member names the list for themselves.
     */
    async renameWorkspace(code: string, name: string) {
        const user = await this.waitForAuth();
        const cleaned = this.cleanName(name);
        const previous = this.workspaces;
        const list = previous.map((w) => (w.code === code ? { ...w, name: cleaned } : w));

        // Update the menu at once; put the old names back if saving fails.
        this.workspacesSubject.next(list);

        try {
            await this.saveProfile(user.uid, { workspaces: list });
        } catch (err) {
            this.workspacesSubject.next(previous);
            throw err;
        }
    }

    /**
     * Removes a workspace from the sidebar only. The user stays a member,
     * so they can add it back with the same code. Returns the next active code.
     */
    async removeWorkspace(code: string): Promise<string | null> {
        const user = await this.waitForAuth();
        const list = this.workspaces.filter((w) => w.code !== code);

        await this.saveProfile(user.uid, { workspaces: list });
        this.workspacesSubject.next(list);

        if (this.activeWorkspaceCode !== code) {
            return this.activeWorkspaceCode;
        }

        await this.clearActiveWorkspace();

        const next = list[0]?.code ?? null;
        if (next) await this.setActiveWorkspace(next);
        return next;
    }

    private async loadForUser(uid: string) {
        const snap = await getDoc(this.getUserDocRef(uid));
        const data = (snap.exists() ? snap.data() : {}) as UserProfileDoc;

        let list = (data.workspaces ?? []).filter((w) => w && WORKSPACE_CODE_PATTERN.test(w.code));
        let active = data.activeWorkspaceCode ?? null;

        // Users from before the sidebar list: keep their existing workspace.
        if (list.length === 0 && active && await this.workspaceExists(active)) {
            list = [{ code: active, name: '' }];
            await this.saveProfile(uid, { workspaces: list });
        }

        if (active && !list.some((w) => w.code === active)) {
            active = list[0]?.code ?? null;
        }

        this.loadedForUid = uid;
        this.workspacesSubject.next(list);
        this.activeWorkspaceCodeSubject.next(active);

        if (list.length === 0) {
            await this.createWorkspace();
        }
    }

    private async addToList(uid: string, entry: WorkspaceEntry, makeActive: boolean) {
        const list = [...this.workspaces.filter((w) => w.code !== entry.code), entry];

        await this.saveProfile(uid, {
            workspaces: list,
            ...(makeActive ? { activeWorkspaceCode: entry.code } : {})
        });

        this.workspacesSubject.next(list);
        if (makeActive) this.activeWorkspaceCodeSubject.next(entry.code);
    }

    private cleanName(name: string): string {
        return (name ?? '').trim().slice(0, MAX_NAME_LENGTH);
    }

    private async saveProfile(uid: string, data: Partial<UserProfileDoc>) {
        await setDoc(this.getUserDocRef(uid), data, { merge: true });
    }

    private async ensureUserProfile(uid: string, email: string | null, displayName: string | null) {
        await setDoc(this.getUserDocRef(uid), {
            email,
            displayName,
            createdAt: serverTimestamp()
        }, { merge: true });
    }

    private getUserDocRef(uid: string) {
        return doc(this._firestore, `users/${uid}`);
    }

    private async waitForAuth() {
        await this._auth.authStateReady();

        const user = this._auth.currentUser;
        if (!user) {
            throw new Error('User not authenticated');
        }

        return user;
    }
}
