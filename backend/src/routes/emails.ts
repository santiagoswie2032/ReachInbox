import { Router, Request, Response } from 'express';
import { requireAuth } from '../middleware/auth';
import { scheduleEmails } from '../services/scheduler';
import prisma from '../config/db';

const router = Router();

router.post('/schedule', requireAuth, async (req: Request, res: Response) => {
    try {
        const { subject, body, recipients, scheduledAt, delayBetweenMs, hourlyLimit } = req.body;

        if (!subject || !body || !recipients || !Array.isArray(recipients) || recipients.length === 0) {
            return res.status(400).json({ error: 'Missing required fields: subject, body, recipients' });
        }

        if (!scheduledAt) {
            return res.status(400).json({ error: 'scheduledAt is required' });
        }

        const scheduledDate = new Date(scheduledAt);
        if (isNaN(scheduledDate.getTime())) {
            return res.status(400).json({ error: 'Invalid scheduledAt date' });
        }

        const jobs = await scheduleEmails({
            userId: req.session.userId!,
            recipients,
            subject,
            body,
            scheduledAt: scheduledDate,
            delayBetweenMs: delayBetweenMs || 2000,
            hourlyLimit: hourlyLimit || 200,
        });

        res.status(201).json({
            message: `Scheduled ${jobs.length} emails`,
            count: jobs.length,
            jobs: jobs.map(j => ({
                id: j.id,
                recipientEmail: j.recipientEmail,
                scheduledAt: j.scheduledAt,
                status: j.status,
            })),
        });
    } catch (err: any) {
        console.error('Failed to schedule emails:', err);
        res.status(500).json({ error: 'Failed to schedule emails' });
    }
});

router.get('/scheduled', requireAuth, async (req: Request, res: Response) => {
    try {
        const page = parseInt(req.query.page as string) || 1;
        const limit = parseInt(req.query.limit as string) || 50;
        const offset = (page - 1) * limit;

        const [emails, total] = await Promise.all([
            prisma.emailJob.findMany({
                where: {
                    userId: req.session.userId!,
                    status: { in: ['PENDING', 'QUEUED'] },
                },
                orderBy: { scheduledAt: 'asc' },
                skip: offset,
                take: limit,
            }),
            prisma.emailJob.count({
                where: {
                    userId: req.session.userId!,
                    status: { in: ['PENDING', 'QUEUED'] },
                },
            }),
        ]);

        res.json({ emails, total, page, limit });
    } catch (err: any) {
        console.error('Failed to fetch scheduled emails:', err);
        res.status(500).json({ error: 'Failed to fetch scheduled emails' });
    }
});

router.get('/sent', requireAuth, async (req: Request, res: Response) => {
    try {
        const page = parseInt(req.query.page as string) || 1;
        const limit = parseInt(req.query.limit as string) || 50;
        const offset = (page - 1) * limit;

        const [emails, total] = await Promise.all([
            prisma.emailJob.findMany({
                where: {
                    userId: req.session.userId!,
                    status: { in: ['SENT', 'FAILED'] },
                },
                orderBy: { sentAt: 'desc' },
                skip: offset,
                take: limit,
            }),
            prisma.emailJob.count({
                where: {
                    userId: req.session.userId!,
                    status: { in: ['SENT', 'FAILED'] },
                },
            }),
        ]);

        res.json({ emails, total, page, limit });
    } catch (err: any) {
        console.error('Failed to fetch sent emails:', err);
        res.status(500).json({ error: 'Failed to fetch sent emails' });
    }
});

export default router;
