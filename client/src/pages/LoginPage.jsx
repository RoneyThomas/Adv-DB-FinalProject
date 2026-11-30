import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { FormField } from '../components/FormField';
import { Message } from '../components/Message';

export function LoginPage() {
    const { user, isStaff, login, logout } = useAuth();
    const navigate = useNavigate();
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');
    const [loading, setLoading] = useState(false);

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');
        setSuccess('');
        setLoading(true);
        try {
            const loggedIn = await login(username, password);
            setSuccess(
                `Welcome ${loggedIn.FIRSTNAME || loggedIn.USERNAME}! Signed in as ${loggedIn.role}.`
            );
            navigate(loggedIn.role === 'staff' ? '/admin/products' : '/');
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="grid-2">
            <section className="card form-stack">
                <div>
                    <h1>Sign In to Brewbean&apos;s</h1>
                    <p className="subtitle">
                        Authenticates against <code>BB_SHOPPER</code> via{' '}
                        <code>PKG_SECURITY.LOGIN_SP</code> and logs to <code>BB_AUDIT_LOGON</code>.
                    </p>
                </div>

                <Message type="error" text={error} onDismiss={() => setError('')} />
                <Message type="success" text={success} onDismiss={() => setSuccess('')} />

                {user ? (
                    <div className="form-stack">
                        <p>
                            Currently signed in as{' '}
                            <strong>
                                {user.FIRSTNAME} {user.LASTNAME} ({user.USERNAME})
                            </strong>{' '}
                            with role <strong>{isStaff ? 'staff' : 'shopper'}</strong>.
                        </p>
                        <button type="button" className="btn btn-secondary" onClick={logout}>
                            Sign Out
                        </button>
                    </div>
                ) : (
                    <form onSubmit={handleSubmit} className="form-stack">
                        <FormField
                            label="Username"
                            hint="Example: Crackj (staff) or rat55 (shopper)"
                            value={username}
                            onChange={(e) => setUsername(e.target.value)}
                            required
                            autoComplete="username"
                            errorText="Enter your Brewbean's username."
                        />
                        <FormField
                            label="Password"
                            type="password"
                            hint="Case-sensitive shopper password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            required
                            autoComplete="current-password"
                            errorText="Enter your password."
                        />
                        <button type="submit" className="btn btn-primary" disabled={loading}>
                            {loading ? 'Signing in...' : 'Sign In'}
                        </button>
                    </form>
                )}
            </section>

            <section className="card form-stack">
                <h2>Demo Accounts</h2>
                <p className="subtitle">
                    Staff usernames are configured in Oracle <code>BB_CONFIG</code> (<code>STAFF_USERNAMES</code>).
                </p>
                <div className="form-stack">
                    <div className="message message-info">
                        <span>
                            <strong>Staff (John Carter):</strong> <code>Crackj</code> / <code>flyby</code>
                        </span>
                        <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => {
                                setUsername('Crackj');
                                setPassword('flyby');
                            }}
                        >
                            Fill
                        </button>
                    </div>
                    <div className="message message-info">
                        <span>
                            <strong>Staff (Margaret Somner):</strong> <code>MaryS</code> / <code>pupper</code>
                        </span>
                        <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => {
                                setUsername('MaryS');
                                setPassword('pupper');
                            }}
                        >
                            Fill
                        </button>
                    </div>
                    <div className="message message-info">
                        <span>
                            <strong>Shopper (Kenny Ratman):</strong> <code>rat55</code> / <code>kile</code>
                        </span>
                        <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => {
                                setUsername('rat55');
                                setPassword('kile');
                            }}
                        >
                            Fill
                        </button>
                    </div>
                </div>
            </section>
        </div>
    );
}
