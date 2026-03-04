import emailQueue from '../config/queue';
import prisma from '../config/db';
import redis from '../config/redis';

interface ScheduleParams {
    userId: string;
    recipients: string[];
    subject: string;
    body: string;
    scheduledAt: Date;
    delayBetweenMs: number;
    hourlyLimit: number;
}

function getHourWindow(date: Date): string {
    const d = new Date(date);
    d.setMinutes(0, 0, 0);
    return d.toISOString();
}

export async function scheduleEmails(params: ScheduleParams) {
    const { userId, recipients, subject, body, scheduledAt, delayBetweenMs, hourlyLimit } = params;

    const maxPerHour = hourlyLimit || parseInt(process.env.MAX_EMAILS_PER_HOUR || '200');
    const minDelay = Math.max(delayBetweenMs, parseInt(process.env.MIN_DELAY_BETWEEN_EMAILS_MS || '2000'));

    const jobs = [];
    let currentTime = new Date(scheduledAt).getTime();
    let emailsInCurrentHour = 0;
    let currentHourWindow = getHourWindow(new Date(currentTime));

    for (let i = 0; i < recipients.length; i++) {
        const jobTime = new Date(currentTime);
        const hourWindow = getHourWindow(jobTime);

        if (hourWindow !== currentHourWindow) {
            currentHourWindow = hourWindow;
            emailsInCurrentHour = 0;
        }

        if (emailsInCurrentHour >= maxPerHour) {
            const nextHour = new Date(currentHourWindow);
            nextHour.setHours(nextHour.getHours() + 1);
            currentTime = nextHour.getTime();
            currentHourWindow = getHourWindow(new Date(currentTime));
            emailsInCurrentHour = 0;
        }

        const emailJob = await prisma.emailJob.create({
            data: {
                userId,
                recipientEmail: recipients[i],
                subject,
                body,
                status: 'PENDING',
                scheduledAt: new Date(currentTime),
            },
        });

        const delay = Math.max(0, currentTime - Date.now());

        const bullJob = await emailQueue.add(
            'send-email',
            {
                emailJobId: emailJob.id,
                recipientEmail: recipients[i],
                subject,
                body,
            },
            {
                delay,
                jobId: emailJob.id,
            }
        );

        await prisma.emailJob.update({
            where: { id: emailJob.id },
            data: { status: 'QUEUED', bullJobId: bullJob.id },
        });

        jobs.push(emailJob);
        emailsInCurrentHour++;
        currentTime += minDelay;
    }

    return jobs;
}

export async function checkRateLimit(senderEmail: string): Promise<boolean> {
    const hourWindow = getHourWindow(new Date());
    const key = `ratelimit:${senderEmail}:${hourWindow}`;
    const maxPerHour = parseInt(process.env.MAX_EMAILS_PER_HOUR || '200');

    const current = await redis.get(key);
    if (current && parseInt(current) >= maxPerHour) {
        return false;
    }
    return true;
}

export async function incrementRateLimit(senderEmail: string): Promise<number> {
    const hourWindow = getHourWindow(new Date());
    const key = `ratelimit:${senderEmail}:${hourWindow}`;

    const count = await redis.incr(key);
    if (count === 1) {
        await redis.expire(key, 3600);
    }
    return count;
}

export async function getDelayUntilNextWindow(): Promise<number> {
    const now = new Date();
    const nextHour = new Date(now);
    nextHour.setHours(nextHour.getHours() + 1, 0, 0, 0);
    return nextHour.getTime() - now.getTime();
}

export async function recoverPendingJobs() {
    const pendingJobs = await prisma.emailJob.findMany({
        where: {
            status: { in: ['PENDING', 'QUEUED'] },
            scheduledAt: { gte: new Date() },
        },
    });

    let recovered = 0;
    for (const job of pendingJobs) {
        const existingJob = job.bullJobId ? await emailQueue.getJob(job.bullJobId) : null;
        if (existingJob) continue;

        const delay = Math.max(0, new Date(job.scheduledAt).getTime() - Date.now());
        const bullJob = await emailQueue.add(
            'send-email',
            {
                emailJobId: job.id,
                recipientEmail: job.recipientEmail,
                subject: job.subject,
                body: job.body,
            },
            {
                delay,
                jobId: job.id,
            }
        );

        await prisma.emailJob.update({
            where: { id: job.id },
            data: { status: 'QUEUED', bullJobId: bullJob.id },
        });
        recovered++;
    }

    console.log(`Recovered ${recovered} pending jobs after restart`);
}
