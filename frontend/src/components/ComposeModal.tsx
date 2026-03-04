import { useState } from 'react';
import Papa from 'papaparse';
import toast from 'react-hot-toast';
import Modal from './Modal';
import Input from './Input';
import Button from './Button';
import FileUpload from './FileUpload';
import Spinner from './Spinner';
import { scheduleEmails } from '../services/api';

interface ComposeModalProps {
    isOpen: boolean;
    onClose: () => void;
    onScheduled: () => void;
}

function extractEmails(text: string): string[] {
    const emailRegex = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
    const matches = text.match(emailRegex) || [];
    return [...new Set(matches)];
}

export default function ComposeModal({ isOpen, onClose, onScheduled }: ComposeModalProps) {
    const [subject, setSubject] = useState('');
    const [body, setBody] = useState('');
    const [recipients, setRecipients] = useState<string[]>([]);
    const [startTime, setStartTime] = useState('');
    const [delaySeconds, setDelaySeconds] = useState(2);
    const [hourlyLimit, setHourlyLimit] = useState(200);
    const [submitting, setSubmitting] = useState(false);

    const handleFileSelected = (file: File) => {
        const reader = new FileReader();
        reader.onload = (e) => {
            const text = e.target?.result as string;

            if (file.name.endsWith('.csv')) {
                Papa.parse(text, {
                    complete: (result) => {
                        const emails: string[] = [];
                        result.data.forEach((row: any) => {
                            if (Array.isArray(row)) {
                                row.forEach((cell: string) => {
                                    const found = extractEmails(String(cell));
                                    emails.push(...found);
                                });
                            }
                        });
                        setRecipients([...new Set(emails)]);
                    },
                });
            } else {
                setRecipients(extractEmails(text));
            }
        };
        reader.readAsText(file);
    };

    const handleSubmit = async () => {
        if (!subject.trim()) {
            toast.error('Subject is required');
            return;
        }
        if (!body.trim()) {
            toast.error('Body is required');
            return;
        }
        if (recipients.length === 0) {
            toast.error('Upload a file with email addresses');
            return;
        }
        if (!startTime) {
            toast.error('Start time is required');
            return;
        }

        setSubmitting(true);
        try {
            await scheduleEmails({
                subject,
                body,
                recipients,
                scheduledAt: new Date(startTime).toISOString(),
                delayBetweenMs: delaySeconds * 1000,
                hourlyLimit,
            });
            toast.success(`Scheduled ${recipients.length} emails`);
            resetForm();
            onScheduled();
            onClose();
        } catch (err: any) {
            toast.error(err.response?.data?.error || 'Failed to schedule emails');
        } finally {
            setSubmitting(false);
        }
    };

    const resetForm = () => {
        setSubject('');
        setBody('');
        setRecipients([]);
        setStartTime('');
        setDelaySeconds(2);
        setHourlyLimit(200);
    };

    return (
        <Modal isOpen={isOpen} onClose={onClose} title="Compose New Email">
            <div className="flex flex-col gap-4">
                <Input
                    label="Subject"
                    placeholder="Enter email subject"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                />

                <div className="flex flex-col gap-1.5">
                    <label className="text-sm font-medium text-zinc-300">Body</label>
                    <textarea
                        placeholder="Enter email body"
                        value={body}
                        onChange={(e) => setBody(e.target.value)}
                        rows={4}
                        className="w-full px-3 py-2 bg-zinc-800 border border-zinc-700 rounded-lg text-zinc-200 placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-colors resize-none"
                    />
                </div>

                <div className="flex flex-col gap-1.5">
                    <label className="text-sm font-medium text-zinc-300">Recipients</label>
                    <FileUpload onFileSelected={handleFileSelected} />
                    {recipients.length > 0 && (
                        <p className="text-xs text-zinc-400">
                            {recipients.length} email address{recipients.length !== 1 ? 'es' : ''} detected
                        </p>
                    )}
                </div>

                <Input
                    label="Start Time"
                    type="datetime-local"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                />

                <div className="grid grid-cols-2 gap-4">
                    <Input
                        label="Delay Between Emails (seconds)"
                        type="number"
                        min={1}
                        value={delaySeconds}
                        onChange={(e) => setDelaySeconds(parseInt(e.target.value) || 1)}
                    />
                    <Input
                        label="Hourly Limit"
                        type="number"
                        min={1}
                        value={hourlyLimit}
                        onChange={(e) => setHourlyLimit(parseInt(e.target.value) || 1)}
                    />
                </div>

                <div className="flex justify-end gap-3 pt-2">
                    <Button variant="secondary" onClick={onClose}>Cancel</Button>
                    <Button onClick={handleSubmit} disabled={submitting}>
                        {submitting ? <><Spinner size="sm" /><span className="ml-2">Scheduling...</span></> : 'Schedule'}
                    </Button>
                </div>
            </div>
        </Modal>
    );
}
