export default function Spinner({ size = 'md' }: { size?: 'sm' | 'md' | 'lg' }) {
    const sizeMap: Record<string, string> = {
        sm: 'w-4 h-4',
        md: 'w-6 h-6',
        lg: 'w-8 h-8',
    };

    return (
        <div className={`${sizeMap[size]} border-2 border-zinc-600 border-t-blue-500 rounded-full animate-spin`} />
    );
}
