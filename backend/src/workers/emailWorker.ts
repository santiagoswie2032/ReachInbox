import { Worker, Job } from 'bullmq';
import prisma from '../config/db';
import { getEtherealTransporter } from '../config/email';
import { checkRateLimit, incrementRateLimit, getDelayUntilNextWindow } from '../services/scheduler';
import emailQueue, { connection } from '../config/queue';

interface EmailJobData {
    emailJobId: string;
    recipientEmail: string;
    subject: string;
    body: string;
}

export function startWorker() {
    const concurrency = parseInt(process.env.WORKER_CONCURRENCY || '5');

    const worker = new Worker<EmailJobData>(
        'email-queue',
        async (job: Job<EmailJobData>) => {
            const { emailJobId, recipientEmail, subject, body } = job.data;

            const emailJob = await prisma.emailJob.findUnique({ where: { id: emailJobId } });
            if (!emailJob || emailJob.status === 'SENT') {
                return { skipped: true, reason: 'already sent or missing' };
            }

            const senderKey = emailJob.senderEmail || 'default';
            const withinLimit = await checkRateLimit(senderKey);

            if (!withinLimit) {
                const delayMs = await getDelayUntilNextWindow();
                await emailQueue.add('send-email', job.data, {
                    delay: delayMs,
                    jobId: `${emailJobId}-retry-${Date.now()}`,
                });

                await prisma.emailJob.update({
                    where: { id: emailJobId },
                    data: {
                        scheduledAt: new Date(Date.now() + delayMs),
                        status: 'QUEUED',
                    },
                });

                return { rescheduled: true, nextAttempt: new Date(Date.now() + delayMs) };
            }

            await incrementRateLimit(senderKey);

            const { transporter, senderEmail } = await getEtherealTransporter(senderKey);

            try {
                const info = await transporter.sendMail({
                    from: senderEmail,
                    to: recipientEmail,
                    subject: subject,
                    text: body,
                    html: `<p>${body}</p>`,
                });

                await prisma.emailJob.update({
                    where: { id: emailJobId },
                    data: {
                        status: 'SENT',
                        sentAt: new Date(),
                        senderEmail: senderEmail,
                    },
                });

                console.log(`Sent email to ${recipientEmail} - Message ID: ${info.messageId}`);
                return { sent: true, messageId: info.messageId };
            } catch (err: any) {
                await prisma.emailJob.update({
                    where: { id: emailJobId },
                    data: {
                        status: 'FAILED',
                        failReason: err.message || 'Unknown error',
                    },
                });
                throw err;
            }
        },
        {
            connection,
            concurrency,
        }
    );

    worker.on('failed', (job, err) => {
        console.error(`Job ${job?.id} failed:`, err.message);
    });

    worker.on('completed', (job) => {
        console.log(`Job ${job.id} completed`);
    });

    console.log(`Email worker started with concurrency: ${concurrency}`);
    return worker;
}
