import { useState } from 'react';
import { apiFetch } from '../api';
import { useAuth } from '../context/AuthContext';
import { DataTable } from '../components/DataTable';
import { DynamicSelect } from '../components/DynamicSelect';
import { FormField } from '../components/FormField';
import { Message } from '../components/Message';

export function ShippingPage() {
    const { isStaff } = useAuth();
    const [idBasket, setIdBasket] = useState('3');
    const [shipDate, setShipDate] = useState('2012-02-20');
    const [shipper, setShipper] = useState('UPS');
    const [trackingNumber, setTrackingNumber] = useState('');
    const [history, setHistory] = useState([]);
    const [columns, setColumns] = useState([]);
    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');

    if (!isStaff) {
        return (
            <Message
                type="error"
                text="Staff access required. Sign in as Crackj or MaryS on the Login page."
            />
        );
    }

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');
        setSuccess('');
        try {
            await apiFetch(`/orders/${idBasket}/ship`, {
                method: 'POST',
                body: JSON.stringify({ shipDate, shipper, trackingNumber }),
            });
            setSuccess(`Recorded Stage 3 shipment for Basket #${idBasket}.`);
            const trackRes = await apiFetch(`/orders/${idBasket}/status`);
            setHistory(trackRes.data || []);
            setColumns(trackRes.columns || []);
        } catch (err) {
            setError(err.message);
        }
    };

    return (
        <div className="form-stack">
            <div className="page-header">
                <div>
                    <h1>Shipping Department</h1>
                    <p className="subtitle">
                        Updates shipping status (Stage 3) via <code>PKG_ORDERS.STATUS_SHIP_SP</code>.
                    </p>
                </div>
            </div>

            <Message type="error" text={error} onDismiss={() => setError('')} />
            <Message type="success" text={success} onDismiss={() => setSuccess('')} />

            <section className="card form-stack">
                <h2>Record Shipment</h2>
                <p className="subtitle">
                    Assignment test: Basket <code>3</code>, Date <code>2012-02-20</code>, Shipper{' '}
                    <code>UPS</code>, Tracking <code>ZW2384YXK4957</code>.
                </p>
                <form onSubmit={handleSubmit} className="form-stack">
                    <div className="form-row">
                        <DynamicSelect
                            lookupName="baskets"
                            label="Basket"
                            includeBlank={false}
                            value={idBasket}
                            onChange={setIdBasket}
                        />
                        <FormField
                            label="Ship Date"
                            type="date"
                            value={shipDate}
                            onChange={(e) => setShipDate(e.target.value)}
                            required
                        />
                        <DynamicSelect
                            lookupName="shippers"
                            label="Shipper"
                            includeBlank={false}
                            value={shipper}
                            onChange={setShipper}
                        />
                        <FormField
                            label="Tracking Number"
                            hint="Max 20 characters"
                            maxLength={20}
                            value={trackingNumber}
                            onChange={(e) => setTrackingNumber(e.target.value)}
                            required
                            placeholder="ZW2384YXK4957"
                        />
                    </div>
                    <div>
                        <button type="submit" className="btn btn-primary">
                            Record Shipment
                        </button>
                    </div>
                </form>
            </section>

            {history.length > 0 && (
                <DataTable
                    caption={`Updated Status History for Basket #${idBasket}`}
                    columns={columns}
                    rows={history}
                />
            )}
        </div>
    );
}
