import { Queue } from 'bullmq';

const connection = {
    host: process.env.REDIS_HOST || 'localhost',
    port: parseInt(process.env.REDIS_PORT || '6379'),
};

const emailQueue = new Queue('email-queue', {
    connection,
    defaultJobOptions: {
        removeOnComplete: { count: 1000 },
        removeOnFail: { count: 500 },
        attempts: 3,
        backoff: {
            type: 'exponential',
            delay: 5000,
        },
    },
});

export { connection };
export default emailQueue;
