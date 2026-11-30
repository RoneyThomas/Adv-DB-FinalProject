import { useState } from 'react';
import { apiFetch } from '../api';
import { useAuth } from '../context/AuthContext';
import { DynamicSelect } from '../components/DynamicSelect';
import { FormField } from '../components/FormField';
import { Message } from '../components/Message';

export function CheckoutPage() {
    const { basketId, setBasketId } = useAuth();

    // Two-box tax calculator (required by assignment)
    const [taxState, setTaxState] = useState('VA');
    const [taxSubtotal, setTaxSubtotal] = useState('100');
    const [taxOutput, setTaxOutput] = useState(null);

    // Stock check & checkout
    const [shipState, setShipState] = useState('VA');
    const [promoCode, setPromoCode] = useState('');
    const [stockCheck, setStockCheck] = useState(null);
    const [receipt, setReceipt] = useState(null);
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);

    const handleCalcTax = async (e) => {
        e.preventDefault();
        setError('');
        try {
            const qs = new URLSearchParams({ state: taxState, subtotal: taxSubtotal });
            const res = await apiFetch(`/tax?${qs.toString()}`);
            setTaxOutput(res.data);
        } catch (err) {
            setError(err.message);
        }
    };

    const handleStockCheck = async () => {
        setError('');
        setStockCheck(null);
        try {
            const res = await apiFetch(`/baskets/${basketId}/stock-check`);
            setStockCheck(res.data);
        } catch (err) {
            setError(err.message);
        }
    };

    const handleCheckout = async (e) => {
        e.preventDefault();
        setError('');
        setReceipt(null);
        setLoading(true);
        try {
            const res = await apiFetch(`/baskets/${basketId}/checkout`, {
                method: 'POST',
                body: JSON.stringify({ shipState, promoCode }),
            });
            setReceipt(res.data);
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="form-stack">
            <div className="page-header">
                <div>
                    <h1>Checkout &amp; Tax Calculator</h1>
                    <p className="subtitle">
                        Calls <code>TAX_COST_SP</code>, <code>CHECK_BASKET_STOCK_SP</code>,{' '}
                        <code>PROMO_APPLY_SP</code>, and transactional <code>CHECKOUT_SP</code>.
                    </p>
                </div>
            </div>

            <Message type="error" text={error} onDismiss={() => setError('')} />

            <div className="grid-2">
                <section className="card form-stack">
                    <h2>Tax Calculator (<code>TAX_COST_SP</code>)</h2>
                    <p className="subtitle">
                        Test VA + $100 ($4.50) or an unknown state like ZZ ($0.00).
                    </p>
                    <form onSubmit={handleCalcTax} className="form-stack">
                        <FormField
                            label="State Code"
                            hint="2-letter code (e.g. VA, NC, SC, or ZZ)"
                            value={taxState}
                            onChange={(e) => setTaxState(e.target.value)}
                            required
                        />
                        <FormField
                            label="Subtotal ($)"
                            type="number"
                            step="0.01"
                            min="0"
                            value={taxSubtotal}
                            onChange={(e) => setTaxSubtotal(e.target.value)}
                            required
                        />
                        <button type="submit" className="btn btn-secondary">
                            Calculate Tax
                        </button>
                    </form>
                    {taxOutput && (
                        <div className="message message-info">
                            <span>
                                Tax for <strong>{taxOutput.state || '(blank)'}</strong> on $
                                {Number(taxOutput.subtotal).toFixed(2)}: <strong>${Number(taxOutput.tax).toFixed(2)}</strong>
                            </span>
                        </div>
                    )}
                </section>

                <section className="card form-stack">
                    <h2>Place Order (<code>CHECKOUT_SP</code>)</h2>
                    <form onSubmit={handleCheckout} className="form-stack">
                        <DynamicSelect
                            lookupName="baskets"
                            label="Basket to Checkout"
                            value={basketId}
                            onChange={setBasketId}
                            required
                        />
                        <DynamicSelect
                            lookupName="states"
                            label="Shipping State"
                            includeBlank={false}
                            value={shipState}
                            onChange={setShipState}
                        />
                        <FormField
                            label="Promo Code (Optional)"
                            hint="Shoppers 21 & 22 have active promo code 'B' (5% off)"
                            value={promoCode}
                            onChange={(e) => setPromoCode(e.target.value)}
                            placeholder="e.g. B"
                        />

                        <div className="form-row">
                            <button
                                type="button"
                                className="btn btn-secondary"
                                onClick={handleStockCheck}
                                disabled={!basketId}
                            >
                                Check Basket Stock
                            </button>
                            <button
                                type="submit"
                                className="btn btn-primary"
                                disabled={loading || !basketId}
                            >
                                {loading ? 'Placing Order...' : 'Place Order'}
                            </button>
                        </div>
                    </form>

                    {stockCheck && (
                        <Message
                            type={stockCheck.inStock ? 'success' : 'info'}
                            text={`Stock Check (Basket #${stockCheck.idBasket}): ${stockCheck.message}`}
                        />
                    )}

                    {receipt && (
                        <div className="message message-success">
                            <span>
                                Order placed for Basket #{receipt.idBasket}! Subtotal: $
                                {Number(receipt.subtotal).toFixed(2)} | Discount: -$
                                {Number(receipt.discount || 0).toFixed(2)} | Shipping: $
                                {Number(receipt.shipping).toFixed(2)} | Tax: $
                                {Number(receipt.tax).toFixed(2)} | Total:{' '}
                                <strong>${Number(receipt.total).toFixed(2)}</strong>
                            </span>
                        </div>
                    )}
                </section>
            </div>
        </div>
    );
}
