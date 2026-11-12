const express = require('express');
const { execute, oracledb } = require('../db/oracle');

const router = express.Router();

// GET /api/v1/products?departmentId=&active=&search=
router.get('/', async (req, res) => {
    const conditions = [];
    const binds = {};

    if (req.query.departmentId !== undefined) {
        const deptId = Number(req.query.departmentId);
        if (!Number.isInteger(deptId)) {
            return res.status(400).json({ error: 'Invalid departmentId' });
        }
        conditions.push('p.idDepartment = :departmentId');
        binds.departmentId = deptId;
    }

    if (req.query.active !== undefined) {
        binds.active = Number(req.query.active);
        conditions.push('p.Active = :active');
    }

    if (req.query.search) {
        binds.search = `%${req.query.search.trim().toLowerCase()}%`;
        conditions.push(
            '(LOWER(p.ProductName) LIKE :search OR LOWER(p.Description) LIKE :search)'
        );
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const result = await execute(
        `SELECT p.idProduct, p.ProductName, p.Description, p.ProductImage, p.Price,
                p.SaleStart, p.SaleEnd, p.SalePrice, p.Active, p.Featured,
                p.FeatureStart, p.FeatureEnd, p.Type, p.idDepartment,
                d.DeptName, p.stock, p.ordered, p.reorder
           FROM BB_Product p
           LEFT JOIN BB_Department d ON d.idDepartment = p.idDepartment
           ${whereClause}
          ORDER BY p.idProduct`,
        binds
    );

    res.json({ data: result.rows });
});

// GET /api/v1/products/:id (includes product options)
router.get('/:id', async (req, res) => {
    const idProduct = Number(req.params.id);
    if (!Number.isInteger(idProduct)) {
        return res.status(400).json({ error: 'Invalid product id' });
    }

    const productResult = await execute(
        `SELECT p.idProduct, p.ProductName, p.Description, p.ProductImage, p.Price,
                p.SaleStart, p.SaleEnd, p.SalePrice, p.Active, p.Featured,
                p.FeatureStart, p.FeatureEnd, p.Type, p.idDepartment,
                d.DeptName, p.stock, p.ordered, p.reorder
           FROM BB_Product p
           LEFT JOIN BB_Department d ON d.idDepartment = p.idDepartment
          WHERE p.idProduct = :idProduct`,
        { idProduct }
    );

    if (productResult.rows.length === 0) {
        return res.status(404).json({ error: 'Product not found' });
    }

    const optionsResult = await execute(
        `SELECT po.idProductOption, pod.idOption, pod.OptionName,
                poc.idOptionCategory, poc.CategoryName
           FROM BB_ProductOption po
           JOIN BB_ProductOptionDetail pod ON pod.idOption = po.idOption
           JOIN BB_ProductOptionCategory poc ON poc.idOptionCategory = pod.idOptionCategory
          WHERE po.idProduct = :idProduct
          ORDER BY poc.idOptionCategory, pod.idOption`,
        { idProduct }
    );

    res.json({
        data: {
            ...productResult.rows[0],
            options: optionsResult.rows,
        },
    });
});

// POST /api/v1/products
router.post('/', async (req, res) => {
    const {
        productName,
        description = null,
        productImage = null,
        price,
        active = 1,
        featured = 0,
        type = 'C',
        idDepartment,
        stock = 0,
        reorder = 0,
    } = req.body;

    if (!productName || price === undefined || idDepartment === undefined) {
        return res.status(400).json({
            error: 'productName, price, and idDepartment are required',
        });
    }

    const result = await execute(
        `INSERT INTO BB_Product (
            idProduct, ProductName, Description, ProductImage, Price,
            Active, Featured, Type, idDepartment, stock, ordered, reorder
         ) VALUES (
            bb_prodid_seq.NEXTVAL, :productName, :description, :productImage, :price,
            :active, :featured, :type, :idDepartment, :stock, 0, :reorder
         )
         RETURNING idProduct INTO :idProduct`,
        {
            productName,
            description,
            productImage,
            price: Number(price),
            active: Number(active),
            featured: Number(featured),
            type,
            idDepartment: Number(idDepartment),
            stock: Number(stock),
            reorder: Number(reorder),
            idProduct: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
        }
    );

    res.status(201).json({
        message: 'Product created',
        data: { idProduct: result.outBinds.idProduct[0] },
    });
});

// PUT /api/v1/products/:id
router.put('/:id', async (req, res) => {
    const idProduct = Number(req.params.id);
    if (!Number.isInteger(idProduct)) {
        return res.status(400).json({ error: 'Invalid product id' });
    }

    const allowedFields = {
        productName: 'ProductName',
        description: 'Description',
        productImage: 'ProductImage',
        price: 'Price',
        salePrice: 'SalePrice',
        active: 'Active',
        featured: 'Featured',
        type: 'Type',
        idDepartment: 'idDepartment',
        stock: 'stock',
        ordered: 'ordered',
        reorder: 'reorder',
    };

    const updates = [];
    const binds = { idProduct };

    for (const [bodyKey, colName] of Object.entries(allowedFields)) {
        if (req.body[bodyKey] !== undefined) {
            updates.push(`${colName} = :${bodyKey}`);
            binds[bodyKey] = req.body[bodyKey];
        }
    }

    if (updates.length === 0) {
        return res.status(400).json({ error: 'No valid fields provided to update' });
    }

    const result = await execute(
        `UPDATE BB_Product SET ${updates.join(', ')} WHERE idProduct = :idProduct`,
        binds
    );

    if (result.rowsAffected === 0) {
        return res.status(404).json({ error: 'Product not found' });
    }

    res.json({ message: 'Product updated' });
});

module.exports = router;

