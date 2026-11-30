import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch } from '../api';
import { useAuth } from '../context/AuthContext';
import { DataTable } from '../components/DataTable';
import { DynamicSelect } from '../components/DynamicSelect';
import { FormField } from '../components/FormField';
import { Message } from '../components/Message';

export function BasketPage() {
    const { user, basketId, setBasketId } = useAuth();
    const [basket, setBasket] = useState(null);
    const [stateCode, setStateCode] = useState('VA');
    const [newShopperId, setNewShopperId] = useState(
        String(user?.IDSHOPPER || user?.idshopper || '21')
    );
    const [lookupReload, setLookupReload] = useState(0);
    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');
    const [loading, setLoading] = useState(false);

    const loadBasket = async (targetId = basketId) => {
        if (!targetId) {
            setBasket(null);
            return;
        }
        setLoading(true);
        setError('');
        try {
            const res = await apiFetch(`/baskets/${targetId}`);
            setBasket(res.data);
        } catch (err) {
            setError(err.message);
            setBasket(null);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadBasket(basketId);
    }, [basketId]);

    const handleCreateBasket = async (e) => {
        e.preventDefault();
        setError('');
        setSuccess('');
        try {
            const res = await apiFetch('/baskets', {
                method: 'POST',
                body: JSON.stringify({ idShopper: Number(newShopperId) }),
            });
            const createdId = String(res.data.idBasket);
            setBasketId(createdId);
            setLookupReload((k) => k + 1);
            setSuccess(`Created Basket #${createdId} for Shopper #${newShopperId}.`);
        } catch (err) {
            setError(err.message);
        }
    };

    const handleUpdateQty = async (itemId, nextQty) => {
        setError('');
        setSuccess('');
        try {
            await apiFetch(`/baskets/${basketId}/items/${itemId}`, {
                method: 'PUT',
                body: JSON.stringify({ quantity: Number(nextQty) }),
            });
            setSuccess('Item quantity updated.');
            await loadBasket(basketId);
        } catch (err) {
            setError(err.message);
        }
    };

    const handleRemoveItem = async (itemId) => {
        setError('');
        setSuccess('');
        try {
            await apiFetch(`/baskets/${basketId}/items/${itemId}`, {
                method: 'DELETE',
            });
            setSuccess('Item removed from basket.');
            await loadBasket(basketId);
        } catch (err) {
            setError(err.message);
        }
    };

    const handleRecalcTotals = async () => {
        setError('');
        setSuccess('');
        try {
            await apiFetch(`/baskets/${basketId}/totals`, {
                method: 'POST',
                body: JSON.stringify({ state: stateCode }),
            });
            setSuccess('Basket totals recalculated using SHIP_COST_SF and TAX_COST_SP.');
            await loadBasket(basketId);
        } catch (err) {
            setError(err.message);
        }
    };

    return (
        <div className="form-stack">
            <div className="page-header">
                <div>
                    <h1>Shopping Basket</h1>
                    <p className="subtitle">
                        Managed by <code>PKG_BASKET</code> (<code>BASKET_UPDATE_QTY_SP</code>,{' '}
                        <code>BASKET_REMOVE_SP</code>, <code>BASKET_TOTAL_SP</code>).
                    </p>
                </div>
                <Link className="btn btn-primary" to="/checkout">
                    Proceed to Checkout
                </Link>
            </div>

            <Message type="error" text={error} onDismiss={() => setError('')} />
            <Message type="success" text={success} onDismiss={() => setSuccess('')} />

            <div className="grid-2">
                <section className="card form-stack">
                    <h2>Select Basket</h2>
                    <DynamicSelect
                        lookupName="baskets"
                        label="Active Basket"
                        value={basketId}
                        onChange={setBasketId}
                        reloadKey={lookupReload}
                    />
                </section>

                <section className="card form-stack">
                    <h2>Or Create New Basket</h2>
                    <form onSubmit={handleCreateBasket} className="form-row">
                        <DynamicSelect
                            lookupName="shoppers"
                            label="Shopper"
                            value={newShopperId}
                            onChange={setNewShopperId}
                            includeBlank={false}
                        />
                        <button type="submit" className="btn btn-secondary">
                            New Basket
                        </button>
                    </form>
                </section>
            </div>

            {loading && <div className="card">Loading basket...</div>}

            {basket && (
                <>
                    <DataTable
                        caption={`Basket #${basket.IDBASKET} Items (${basket.items.length})`}
                        columns={['IDBASKETITEM', 'PRODUCTNAME', 'OPTION1_NAME', 'OPTION2_NAME', 'PRICE', 'QUANTITY', 'LINE_TOTAL', 'STOCK']}
                        rows={basket.items}
                        emptyText="This basket is empty."
                        renderActions={
                            basket.ORDERPLACED === 0
                                ? (row) => (
                                      <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                                          <button
                                              type="button"
                                              className="btn btn-secondary btn-sm"
                                              onClick={() =>
                                                  handleUpdateQty(row.IDBASKETITEM, row.QUANTITY + 1)
                                              }
                                          >
                                              +1
                                          </button>
                                          {row.QUANTITY > 1 && (
                                              <button
                                                  type="button"
                                                  className="btn btn-secondary btn-sm"
                                                  onClick={() =>
                                                      handleUpdateQty(row.IDBASKETITEM, row.QUANTITY - 1)
                                                  }
                                              >
                                                  -1
                                              </button>
                                          )}
                                          <button
                                              type="button"
                                              className="btn btn-danger btn-sm"
                                              onClick={() => handleRemoveItem(row.IDBASKETITEM)}
                                          >
                                              Remove
                                          </button>
                                      </div>
                                  )
                                : undefined
                        }
                    />

                    <section className="card form-stack">
                        <h2>Basket Summary</h2>
                        <div className="form-row" style={{ justifyContent: 'space-between' }}>
                            <div>
                                <p>
                                    Status:{' '}
                                    <strong>
                                        {basket.ORDERPLACED === 1 ? 'Order Placed' : 'Open Cart'}
                                    </strong>{' '}
                                    | Items: <strong>{basket.QUANTITY}</strong> | Masked Card:{' '}
                                    <strong>{basket.MASKED_CARD || 'None'}</strong>
                                </p>
                                <p style={{ fontSize: '1.05rem' }}>
                                    Subtotal: <strong>${Number(basket.SUBTOTAL || 0).toFixed(2)}</strong> ·
                                    Shipping: <strong>${Number(basket.SHIPPING || 0).toFixed(2)}</strong> ·
                                    Tax: <strong>${Number(basket.TAX || 0).toFixed(2)}</strong> ·
                                    Total: <strong>${Number(basket.TOTAL || 0).toFixed(2)}</strong>
                                </p>
                            </div>

                            {basket.ORDERPLACED === 0 && (
                                <div className="form-row">
                                    <DynamicSelect
                                        lookupName="states"
                                        label="Tax State"
                                        includeBlank={false}
                                        value={stateCode}
                                        onChange={setStateCode}
                                    />
                                    <button
                                        type="button"
                                        className="btn btn-primary"
                                        onClick={handleRecalcTotals}
                                    >
                                        Calculate Totals
                                    </button>
                                </div>
                            )}
                        </div>
                    </section>
                </>
            )}
        </div>
    );
}
