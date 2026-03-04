import axios from 'axios';
import { ScheduleRequest, EmailJob, PaginatedResponse, User } from '../types';

const apiBaseUrl = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000';

const api = axios.create({
    baseURL: `${apiBaseUrl}/api`,
    withCredentials: true,
});

export async function getCurrentUser(): Promise<User> {
    const { data } = await api.get('/auth/me');
    return data;
}

export async function logout(): Promise<void> {
    await api.post('/auth/logout');
}

export async function scheduleEmails(payload: ScheduleRequest) {
    const { data } = await api.post('/emails/schedule', payload);
    return data;
}

export async function getScheduledEmails(page = 1, limit = 50): Promise<PaginatedResponse<EmailJob>> {
    const { data } = await api.get('/emails/scheduled', { params: { page, limit } });
    return data;
}

export async function getSentEmails(page = 1, limit = 50): Promise<PaginatedResponse<EmailJob>> {
    const { data } = await api.get('/emails/sent', { params: { page, limit } });
    return data;
}
