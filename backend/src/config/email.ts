import nodemailer from 'nodemailer';

interface EtherealAccount {
    user: string;
    pass: string;
}

const accountCache: Map<string, EtherealAccount> = new Map();

export async function getEtherealTransporter(senderKey: string) {
    let account = accountCache.get(senderKey);

    if (!account) {
        const testAccount = await nodemailer.createTestAccount();
        account = { user: testAccount.user, pass: testAccount.pass };
        accountCache.set(senderKey, account);
    }

    const transporter = nodemailer.createTransport({
        host: 'smtp.ethereal.email',
        port: 587,
        secure: false,
        auth: {
            user: account.user,
            pass: account.pass,
        },
    });

    return { transporter, senderEmail: account.user };
}
