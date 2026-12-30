import { Timestamp } from 'firebase/firestore';

export interface Reminder {
    id?: string;
    text: string;
    completed: boolean;
    createdAt?: any;
    createdBy?: string | null;
    /** Optional: when to remind. Missing or null = no reminder time. */
    remindAt?: Timestamp | null;
}
