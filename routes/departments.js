const express = require('express');
const { execute } = require('../db/oracle');

const router = express.Router();

// GET /api/v1/departments
router.get('/', async (req, res) => {
    const result = await execute(
        `SELECT idDepartment, DeptName, DeptDesc, DeptImage
           FROM BB_Department
          ORDER BY idDepartment`
    );
    res.json({ data: result.rows });
});

// GET /api/v1/departments/:id/products
router.get('/:id/products', async (req, res) => {
    const idDepartment = Number(req.params.id);
    if (!Number.isInteger(idDepartment)) {
        return res.status(400).json({ error: 'Invalid department id' });
    }

    const result = await execute(
        `SELECT idProduct, ProductName, Description, ProductImage, Price,
                SaleStart, SaleEnd, SalePrice, Active, Featured, Type,
                idDepartment, stock, ordered, reorder
           FROM BB_Product
          WHERE idDepartment = :idDepartment
          ORDER BY idProduct`,
        { idDepartment }
    );
    res.json({ data: result.rows });
});

module.exports = router;

