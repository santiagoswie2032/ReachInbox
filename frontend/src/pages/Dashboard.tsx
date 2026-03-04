import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import { getScheduledEmails, getSentEmails } from '../services/api';
import { EmailJob } from '../types';
import Tabs from '../components/Tabs';
import EmailTable from '../components/EmailTable';
import ComposeModal from '../components/ComposeModal';
import Button from '../components/Button';

const TABS = ['Scheduled Emails', 'Sent Emails'];

function formatDate(dateStr: string | null) {
    if (!dateStr) return '-';
    return new Date(dateStr).toLocaleString();
}

function StatusBadge({ status }: { status: string }) {
    const colors: Record<string, string> = {
        PENDING: 'bg-yellow-500/15 text-yellow-400',
        QUEUED: 'bg-blue-500/15 text-blue-400',
        SENT: 'bg-green-500/15 text-green-400',
        FAILED: 'bg-red-500/15 text-red-400',
    };

    return (
        <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium ${colors[status] || 'bg-zinc-700 text-zinc-300'}`}>
            {status.toLowerCase()}
        </span>
    );
}

const scheduledColumns = [
    { key: 'recipientEmail', label: 'Email' },
    { key: 'subject', label: 'Subject' },
    {
        key: 'scheduledAt',
        label: 'Scheduled Time',
        render: (val: string) => formatDate(val),
    },
    {
        key: 'status',
        label: 'Status',
        render: (val: string) => <StatusBadge status={val} />,
    },
];

const sentColumns = [
    { key: 'recipientEmail', label: 'Email' },
    { key: 'subject', label: 'Subject' },
    {
        key: 'sentAt',
        label: 'Sent Time',
        render: (val: string) => formatDate(val),
    },
    {
        key: 'status',
        label: 'Status',
        render: (val: string) => <StatusBadge status={val} />,
    },
];

export default function Dashboard() {
    const { user, logout } = useAuth();
    const [activeTab, setActiveTab] = useState(TABS[0]);
    const [composeOpen, setComposeOpen] = useState(false);

    const [scheduledEmails, setScheduledEmails] = useState<EmailJob[]>([]);
    const [sentEmails, setSentEmails] = useState<EmailJob[]>([]);
    const [loadingScheduled, setLoadingScheduled] = useState(true);
    const [loadingSent, setLoadingSent] = useState(true);

    const fetchScheduled = useCallback(async () => {
        setLoadingScheduled(true);
        try {
            const res = await getScheduledEmails();
            setScheduledEmails(res.emails);
        } catch {
            setScheduledEmails([]);
        } finally {
            setLoadingScheduled(false);
        }
    }, []);

    const fetchSent = useCallback(async () => {
        setLoadingSent(true);
        try {
            const res = await getSentEmails();
            setSentEmails(res.emails);
        } catch {
            setSentEmails([]);
        } finally {
            setLoadingSent(false);
        }
    }, []);

    useEffect(() => {
        fetchScheduled();
        fetchSent();
    }, [fetchScheduled, fetchSent]);

    useEffect(() => {
        if (activeTab === TABS[0]) fetchScheduled();
        else fetchSent();
    }, [activeTab, fetchScheduled, fetchSent]);

    const handleScheduled = () => {
        fetchScheduled();
        fetchSent();
    };

    return (
        <div className="min-h-screen bg-[#0f0f11]">
            <header className="border-b border-zinc-800 bg-zinc-900/80 backdrop-blur-sm sticky top-0 z-40">
                <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
                    <h1 className="text-lg font-bold text-zinc-100">ReachInbox</h1>
                    <div className="flex items-center gap-4">
                        <div className="flex items-center gap-3">
                            {user?.avatar && (
                                <img src={user.avatar} alt="" className="w-8 h-8 rounded-full" />
                            )}
                            <div className="hidden sm:block">
                                <p className="text-sm font-medium text-zinc-200">{user?.name}</p>
                                <p className="text-xs text-zinc-400">{user?.email}</p>
                            </div>
                        </div>
                        <Button variant="ghost" size="sm" onClick={logout}>Logout</Button>
                    </div>
                </div>
            </header>

            <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
                <div className="flex items-center justify-between mb-6">
                    <h2 className="text-xl font-semibold text-zinc-100">Dashboard</h2>
                    <Button onClick={() => setComposeOpen(true)} id="compose-btn">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="mr-2">
                            <path d="M12 5v14M5 12h14" />
                        </svg>
                        Compose New Email
                    </Button>
                </div>

                <div className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden">
                    <Tabs tabs={TABS} activeTab={activeTab} onChange={setActiveTab} />

                    <div className="p-1">
                        {activeTab === TABS[0] ? (
                            <EmailTable
                                columns={scheduledColumns}
                                data={scheduledEmails}
                                loading={loadingScheduled}
                                emptyMessage="No scheduled emails yet"
                            />
                        ) : (
                            <EmailTable
                                columns={sentColumns}
                                data={sentEmails}
                                loading={loadingSent}
                                emptyMessage="No sent emails yet"
                            />
                        )}
                    </div>
                </div>
            </main>

            <ComposeModal
                isOpen={composeOpen}
                onClose={() => setComposeOpen(false)}
                onScheduled={handleScheduled}
            />
        </div>
    );
}
