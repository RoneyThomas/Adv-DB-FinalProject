import { useState } from 'react';
import { apiFetch } from '../api';
import { DataTable } from '../components/DataTable';
import { DynamicSelect } from '../components/DynamicSelect';
import { FormField } from '../components/FormField';
import { Message } from '../components/Message';

export function OrderTrackingPage() {
    const [basketInput, setBasketInput] = useState('3');
    const [rows, setRows] = useState([]);
    const [columns, setColumns] = useState([]);
    const [searchedId, setSearchedId] = useState('');
    const [error, setError] = useState('');

    const fetchStatus = async (targetId) => {
        setError('');
        try {
            const res = await apiFetch(`/orders/${targetId}/status`);
            setRows(res.data || []);
            setColumns(res.columns || []);
            setSearchedId(targetId);
        } catch (err) {
            setError(err.message);
            setRows([]);
        }
    };

    const handleSubmit = (e) => {
        e.preventDefault();
        fetchStatus(basketInput);
    };

    return (
        <div className="form-stack">
            <div className="page-header">
                <div>
                    <h1>Order Tracking</h1>
                    <p className="subtitle">
                        Retrieves status history from <code>PKG_ORDERS.ORDER_TRACK_SP</code>.
                    </p>
                </div>
            </div>

            <Message type="error" text={error} onDismiss={() => setError('')} />

            <section className="card form-stack">
                <form onSubmit={handleSubmit} className="form-row">
                    <DynamicSelect
                        lookupName="baskets"
                        label="Pick Basket from Registry"
                        value={basketInput}
                        onChange={(val) => {
                            setBasketInput(val);
                            if (val) fetchStatus(val);
                        }}
                    />
                    <FormField
                        label="Or Enter Basket ID"
                        type="number"
                        min="1"
                        value={basketInput}
                        onChange={(e) => setBasketInput(e.target.value)}
                        required
                    />
                    <button type="submit" className="btn btn-primary">
                        Track Order
                    </button>
                </form>
            </section>

            {searchedId && (
                <DataTable
                    caption={`Order Status History — Basket #${searchedId}`}
                    columns={columns}
                    rows={rows}
                    emptyText={`No status events recorded yet for Basket #${searchedId}.`}
                />
            )}
        </div>
    );
}
