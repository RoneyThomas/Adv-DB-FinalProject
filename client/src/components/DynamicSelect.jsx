import { useEffect, useId, useState } from 'react';
import { apiFetch } from '../api';

/**
 * Reusable dropdown or list box (when size > 1) populated dynamically
 * from Oracle BB_LOOKUP_REGISTRY via GET /api/v1/lookups/:name.
 */
export function DynamicSelect({
    lookupName,
    label,
    value,
    onChange,
    blankLabel = '-- Select --',
    includeBlank = true,
    size,
    required = false,
    hint,
    reloadKey = 0,
}) {
    const id = useId();
    const [items, setItems] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    useEffect(() => {
        let cancelled = false;
        setLoading(true);
        setError('');
        apiFetch(`/lookups/${encodeURIComponent(lookupName)}`)
            .then((res) => {
                if (!cancelled) {
                    setItems(res.data || []);
                }
            })
            .catch((err) => {
                if (!cancelled) {
                    setError(err.message);
                }
            })
            .finally(() => {
                if (!cancelled) {
                    setLoading(false);
                }
            });
        return () => {
            cancelled = true;
        };
    }, [lookupName, reloadKey]);

    return (
        <div className="field">
            <label htmlFor={id}>{label}</label>
            {hint && <span className="hint">{hint}</span>}
            <select
                id={id}
                value={value}
                onChange={(e) => onChange(e.target.value)}
                size={size}
                required={required}
                disabled={loading}
            >
                {includeBlank && <option value="">{loading ? 'Loading...' : blankLabel}</option>}
                {items.map((item) => (
                    <option key={String(item.VALUE)} value={String(item.VALUE)}>
                        {item.LABEL}
                    </option>
                ))}
            </select>
            {error && (
                <div className="error-msg" style={{ display: 'block' }}>
                    {error}
                </div>
            )}
        </div>
    );
}
