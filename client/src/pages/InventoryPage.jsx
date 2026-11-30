import { useEffect, useState } from 'react';
import { apiFetch } from '../api';
import { useAuth } from '../context/AuthContext';
import { DataTable } from '../components/DataTable';
import { Message } from '../components/Message';

export function InventoryPage() {
    const { isStaff } = useAuth();
    const [lowStock, setLowStock] = useState({ columns: [], data: [] });
    const [requests, setRequests] = useState({ columns: [], data: [] });
    const [audit, setAudit] = useState({ columns: [], data: [] });
    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');
    const [loading, setLoading] = useState(true);

    const loadAll = async () => {
        setLoading(true);
        try {
            const [lowRes, reqRes, auditRes] = await Promise.all([
                apiFetch('/inventory/low-stock'),
                apiFetch('/inventory/requests'),
                apiFetch('/reports/PRODUCT_AUDIT'),
            ]);
            setLowStock(lowRes);
            setRequests(reqRes);
            setAudit(auditRes);
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (isStaff) {
            loadAll();
        } else {
            setLoading(false);
        }
    }, [isStaff]);

    if (!isStaff) {
        return (
            <Message
                type="error"
                text="Staff access required. Sign in as Crackj or MaryS on the Login page."
            />
        );
    }

    const handleReorder = async (idProduct) => {
        setError('');
        setSuccess('');
        try {
            const res = await apiFetch('/inventory/reorder', {
                method: 'POST',
                body: JSON.stringify({ idProduct }),
            });
            setSuccess(`Created reorder request #${res.data.idRequest} for Product #${idProduct}.`);
            await loadAll();
        } catch (err) {
            setError(err.message);
        }
    };

    const handleReceive = async (idRequest) => {
        setError('');
        setSuccess('');
        try {
            await apiFetch(`/inventory/requests/${idRequest}/receive`, {
                method: 'POST',
            });
            setSuccess(`Received Request #${idRequest} and updated stock.`);
            await loadAll();
        } catch (err) {
            setError(err.message);
        }
    };

    return (
        <div className="form-stack">
            <div className="page-header">
                <div>
                    <h1>Inventory, Reorders &amp; Audit Log</h1>
                    <p className="subtitle">
                        Managed by <code>PKG_INVENTORY</code> (cursor <code>FOR UPDATE</code> +{' '}
                        <code>WHERE CURRENT OF</code>) and <code>TRG_BB_PRODUCT_AUDIT</code>.
                    </p>
                </div>
                <button type="button" className="btn btn-secondary" onClick={loadAll}>
                    Refresh
                </button>
            </div>

            <Message type="error" text={error} onDismiss={() => setError('')} />
            <Message type="success" text={success} onDismiss={() => setSuccess('')} />

            {loading ? (
                <div className="card">Loading inventory &amp; audit data...</div>
            ) : (
                <>
                    <DataTable
                        caption="Low Stock Products (Stock <= Reorder)"
                        columns={lowStock.columns}
                        rows={lowStock.data}
                        emptyText="All products are above their reorder threshold."
                        renderActions={(row) => (
                            <button
                                type="button"
                                className="btn btn-primary btn-sm"
                                disabled={row.ORDERED > 0}
                                onClick={() => handleReorder(row.IDPRODUCT)}
                            >
                                {row.ORDERED > 0 ? `On Order (${row.ORDERED})` : 'Create Reorder'}
                            </button>
                        )}
                    />

                    <DataTable
                        caption="Product Reorder Requests (BB_PRODUCT_REQUEST)"
                        columns={requests.columns}
                        rows={requests.data}
                        renderActions={(row) =>
                            row.DTRECD === null ? (
                                <button
                                    type="button"
                                    className="btn btn-primary btn-sm"
                                    onClick={() => handleReceive(row.IDREQUEST)}
                                >
                                    Receive Stock
                                </button>
                            ) : (
                                <span className="badge badge-stock">Received</span>
                            )
                        }
                    />

                    <DataTable
                        caption="Product Audit Trail (BB_PRODUCT_AUDIT)"
                        columns={audit.columns}
                        rows={audit.data}
                        emptyText="No product changes audited yet."
                    />
                </>
            )}
        </div>
    );
}
