export interface User {
    id: string;
    email: string;
    name: string;
    avatar: string | null;
}

export interface EmailJob {
    id: string;
    recipientEmail: string;
    senderEmail: string;
    subject: string;
    body: string;
    status: 'PENDING' | 'QUEUED' | 'SENT' | 'FAILED';
    scheduledAt: string;
    sentAt: string | null;
    failReason: string | null;
    createdAt: string;
}

export interface ScheduleRequest {
    subject: string;
    body: string;
    recipients: string[];
    scheduledAt: string;
    delayBetweenMs: number;
    hourlyLimit: number;
}

export interface PaginatedResponse<T> {
    emails: T[];
    total: number;
    page: number;
    limit: number;
}
