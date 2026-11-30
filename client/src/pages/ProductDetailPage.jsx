import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { apiFetch } from '../api';
import { useAuth } from '../context/AuthContext';
import { DynamicSelect } from '../components/DynamicSelect';
import { FormField } from '../components/FormField';
import { Message } from '../components/Message';
import { RadioGroup } from '../components/RadioGroup';

export function ProductDetailPage() {
    const { id } = useParams();
    const { basketId, setBasketId } = useAuth();

    const [product, setProduct] = useState(null);
    const [sizeOptions, setSizeOptions] = useState([]);
    const [formOptions, setFormOptions] = useState([]);
    const [selectedSize, setSelectedSize] = useState('2');
    const [selectedForm, setSelectedForm] = useState('4');
    const [quantity, setQuantity] = useState('1');
    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        setLoading(true);
        setError('');
        Promise.all([
            apiFetch(`/products/${id}`),
            apiFetch('/lookups/sizes'),
            apiFetch('/lookups/forms'),
        ])
            .then(([prodRes, sizesRes, formsRes]) => {
                setProduct(prodRes.data);
                setSizeOptions(
                    (sizesRes.data || []).map((o) => ({ value: o.VALUE, label: o.LABEL }))
                );
                setFormOptions(
                    (formsRes.data || []).map((o) => ({ value: o.VALUE, label: o.LABEL }))
                );
            })
            .catch((err) => setError(err.message))
            .finally(() => setLoading(false));
    }, [id]);

    const handleAddToBasket = async (e) => {
        e.preventDefault();
        setError('');
        setSuccess('');
        if (!basketId) {
            setError('Select or create a basket first.');
            return;
        }
        try {
            await apiFetch(`/baskets/${basketId}/items`, {
                method: 'POST',
                body: JSON.stringify({
                    idProduct: Number(id),
                    price: product.PRICE,
                    quantity: Number(quantity),
                    option1: product.TYPE === 'C' ? Number(selectedSize) : null,
                    option2: product.TYPE === 'C' ? Number(selectedForm) : null,
                }),
            });
            setSuccess(
                `Added ${quantity} × ${product.PRODUCTNAME} to Basket #${basketId}.`
            );
        } catch (err) {
            setError(err.message);
        }
    };

    if (loading) {
        return <div className="card">Loading product details...</div>;
    }

    if (!product) {
        return <Message type="error" text={error || 'Product not found'} />;
    }

    const isCoffee = product.TYPE === 'C';

    return (
        <div className="form-stack">
            <div className="page-header">
                <div>
                    <h1>{product.PRODUCTNAME}</h1>
                    <p className="subtitle">
                        Product #{product.IDPRODUCT} · {product.DEPTNAME || 'General'} · Stock: {product.STOCK}
                    </p>
                </div>
                <Link className="btn btn-secondary" to="/">
                    Back to Catalog
                </Link>
            </div>

            <Message type="error" text={error} onDismiss={() => setError('')} />
            <Message type="success" text={success} onDismiss={() => setSuccess('')} />

            <div className="grid-2">
                <section className="card form-stack">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <h2 style={{ margin: 0 }}>${Number(product.PRICE).toFixed(2)}</h2>
                        <span className={`badge ${product.SALE_STATUS === 'ON SALE!' ? 'badge-sale' : 'badge-deal'}`}>
                            {product.SALE_STATUS}
                        </span>
                    </div>
                    <p>{product.DESCRIPTION}</p>
                    {product.SALEPRICE && (
                        <p className="subtitle">
                            Sale Price: ${Number(product.SALEPRICE).toFixed(2)} (
                            {String(product.SALESTART || '').slice(0, 10)} to{' '}
                            {String(product.SALEEND || '').slice(0, 10)})
                        </p>
                    )}
                </section>

                <section className="card form-stack">
                    <h2>Add to Basket (<code>BASKET_ADD_SP</code>)</h2>
                    <form onSubmit={handleAddToBasket} className="form-stack">
                        <DynamicSelect
                            lookupName="baskets"
                            label="Target Basket"
                            value={basketId}
                            onChange={setBasketId}
                            required
                        />

                        {isCoffee && sizeOptions.length > 0 && (
                            <RadioGroup
                                legend="Bag Size (Option 1)"
                                name="size"
                                value={selectedSize}
                                onChange={setSelectedSize}
                                options={sizeOptions}
                            />
                        )}

                        {isCoffee && formOptions.length > 0 && (
                            <RadioGroup
                                legend="Grind / Form (Option 2)"
                                name="form"
                                value={selectedForm}
                                onChange={setSelectedForm}
                                options={formOptions}
                            />
                        )}

                        <FormField
                            label="Quantity"
                            type="number"
                            min="1"
                            max="99"
                            value={quantity}
                            onChange={(e) => setQuantity(e.target.value)}
                            required
                            errorText="Enter a quantity between 1 and 99."
                        />

                        <div className="form-row">
                            <button type="submit" className="btn btn-primary">
                                Add to Basket
                            </button>
                            <Link className="btn btn-secondary" to="/basket">
                                View Basket #{basketId}
                            </Link>
                        </div>
                    </form>
                </section>
            </div>
        </div>
    );
}
