interface TabsProps {
    tabs: string[];
    activeTab: string;
    onChange: (tab: string) => void;
}

export default function Tabs({ tabs, activeTab, onChange }: TabsProps) {
    return (
        <div className="flex border-b border-zinc-700">
            {tabs.map((tab) => (
                <button
                    key={tab}
                    onClick={() => onChange(tab)}
                    className={`px-5 py-3 text-sm font-medium transition-colors relative cursor-pointer ${activeTab === tab
                            ? 'text-blue-400'
                            : 'text-zinc-400 hover:text-zinc-200'
                        }`}
                >
                    {tab}
                    {activeTab === tab && (
                        <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-blue-500" />
                    )}
                </button>
            ))}
        </div>
    );
}
