import { Router, Request, Response } from 'express';
import passport from 'passport';
import { Strategy as GoogleStrategy } from 'passport-google-oauth20';
import prisma from '../config/db';

const router = Router();

passport.use(
    new GoogleStrategy(
        {
            clientID: process.env.GOOGLE_CLIENT_ID || '',
            clientSecret: process.env.GOOGLE_CLIENT_SECRET || '',
            callbackURL: process.env.GOOGLE_CALLBACK_URL || 'http://localhost:3000/api/auth/google/callback',
        },
        async (_accessToken, _refreshToken, profile, done) => {
            try {
                const email = profile.emails?.[0]?.value || '';
                const avatar = profile.photos?.[0]?.value || '';

                let user = await prisma.user.findUnique({
                    where: { googleId: profile.id },
                });

                if (!user) {
                    user = await prisma.user.create({
                        data: {
                            googleId: profile.id,
                            email,
                            name: profile.displayName,
                            avatar,
                        },
                    });
                }

                done(null, user);
            } catch (err) {
                done(err as Error);
            }
        }
    )
);

passport.serializeUser((user: any, done) => {
    done(null, user.id);
});

passport.deserializeUser(async (id: string, done) => {
    try {
        const user = await prisma.user.findUnique({ where: { id } });
        done(null, user);
    } catch (err) {
        done(err);
    }
});

router.get('/google', passport.authenticate('google', {
    scope: ['profile', 'email'],
}));

router.get('/google/callback',
    passport.authenticate('google', { failureRedirect: '/login' }),
    (req: Request, res: Response) => {
        const user = req.user as any;
        if (user) {
            req.session.userId = user.id;
        }
        res.redirect(process.env.FRONTEND_URL || 'http://localhost:5173');
    }
);

router.get('/me', async (req: Request, res: Response) => {
    if (!req.session?.userId) {
        return res.status(401).json({ error: 'Not authenticated' });
    }

    const user = await prisma.user.findUnique({
        where: { id: req.session.userId },
        select: { id: true, email: true, name: true, avatar: true },
    });

    if (!user) {
        return res.status(401).json({ error: 'User not found' });
    }

    res.json(user);
});

router.post('/logout', (req: Request, res: Response) => {
    req.session.destroy((err) => {
        if (err) {
            return res.status(500).json({ error: 'Failed to logout' });
        }
        res.json({ message: 'Logged out' });
    });
});

export default router;
