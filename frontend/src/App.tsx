import { useAuth } from './context/AuthContext';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Spinner from './components/Spinner';

export default function App() {
    const { user, loading } = useAuth();

    if (loading) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-[#0f0f11]">
                <Spinner size="lg" />
            </div>
        );
    }

    return user ? <Dashboard /> : <Login />;
}
