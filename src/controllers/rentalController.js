// backend/src/controllers/rentalController.js
const db = require('../config/database');

// Obtener todos los alquileres
const getAllRentals = async (req, res, next) => {
    try {
        const result = await db.query(`
            SELECT 
                a.id,
                a.fecha_inicio,
                a.fecha_fin,
                a.estado,
                a.precio_pagado,
                p.nombre as producto_nombre,
                p.email_producto,
                p.password_producto,
                c.nombre as cliente_nombre,
                c.telefono as cliente_telefono,
                CASE 
                    WHEN a.fecha_fin < CURRENT_DATE AND a.estado = 'activo' THEN true
                    ELSE false
                END as vencido_pendiente
            FROM alquileres a
            JOIN productos p ON a.producto_id = p.id
            JOIN clientes c ON a.cliente_id = c.id
            ORDER BY a.fecha_inicio DESC
        `);
        
        res.json({
            success: true,
            data: result.rows,
            count: result.rows.length
        });
    } catch (error) {
        next(error);
    }
};

// Obtener alquiler por ID
const getRentalById = async (req, res, next) => {
    try {
        const { id } = req.params;
        
        const result = await db.query(`
            SELECT 
                a.*,
                p.nombre as producto_nombre,
                p.email_producto,
                p.password_producto,
                c.nombre as cliente_nombre,
                c.telefono as cliente_telefono
            FROM alquileres a
            JOIN productos p ON a.producto_id = p.id
            JOIN clientes c ON a.cliente_id = c.id
            WHERE a.id = $1
        `, [id]);
        
        if (result.rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Alquiler no encontrado'
            });
        }
        
        res.json({
            success: true,
            data: result.rows[0]
        });
    } catch (error) {
        next(error);
    }
};

// Crear nuevo alquiler
const createRental = async (req, res, next) => {
    const client = await db.getClient();
    
    try {
        await client.query('BEGIN');
        
        const {
            producto_id,
            cliente_id,
            fecha_inicio,
            fecha_fin,
            precio_pagado
        } = req.body;
        
        // Validaciones
        if (!producto_id || !cliente_id || !fecha_inicio || !fecha_fin || !precio_pagado) {
            await client.query('ROLLBACK');
            return res.status(400).json({
                success: false,
                message: 'Todos los campos son requeridos'
            });
        }
        
        // Verificar que el producto existe y tiene espacio disponible
        const productCheck = await client.query(`
            SELECT id, nombre, max_usuarios, usuarios_actuales, estado
            FROM productos 
            WHERE id = $1
        `, [producto_id]);
        
        if (productCheck.rows.length === 0) {
            await client.query('ROLLBACK');
            return res.status(404).json({
                success: false,
                message: 'Producto no encontrado'
            });
        }
        
        const product = productCheck.rows[0];
        
        if (product.usuarios_actuales >= product.max_usuarios) {
            await client.query('ROLLBACK');
            return res.status(400).json({
                success: false,
                message: `El producto ${product.nombre} no tiene espacios disponibles`
            });
        }
        
        // Verificar que el cliente existe y está activo
        const clientCheck = await client.query(`
            SELECT id, nombre, estado 
            FROM clientes 
            WHERE id = $1
        `, [cliente_id]);
        
        if (clientCheck.rows.length === 0) {
            await client.query('ROLLBACK');
            return res.status(404).json({
                success: false,
                message: 'Cliente no encontrado'
            });
        }
        
        if (clientCheck.rows[0].estado !== 'activo') {
            await client.query('ROLLBACK');
            return res.status(400).json({
                success: false,
                message: 'El cliente no está activo'
            });
        }
        
        // Validar fechas
        const startDate = new Date(fecha_inicio);
        const endDate = new Date(fecha_fin);
        
        if (endDate <= startDate) {
            await client.query('ROLLBACK');
            return res.status(400).json({
                success: false,
                message: 'La fecha de fin debe ser posterior a la fecha de inicio'
            });
        }
        
        // Crear el alquiler
        const result = await client.query(`
            INSERT INTO alquileres (
                producto_id, 
                cliente_id, 
                fecha_inicio, 
                fecha_fin, 
                precio_pagado
            ) VALUES ($1, $2, $3, $4, $5)
            RETURNING *
        `, [producto_id, cliente_id, fecha_inicio, fecha_fin, precio_pagado]);
        
        await client.query('COMMIT');
        
        res.status(201).json({
            success: true,
            message: 'Alquiler creado exitosamente',
            data: result.rows[0]
        });
        
    } catch (error) {
        await client.query('ROLLBACK');
        next(error);
    } finally {
        client.release();
    }
};

// Actualizar alquiler
const updateRental = async (req, res, next) => {
    try {
        const { id } = req.params;
        const { fecha_inicio, fecha_fin, precio_pagado } = req.body;
        
        // Verificar que el alquiler existe
        const existingRental = await db.query('SELECT * FROM alquileres WHERE id = $1', [id]);
        if (existingRental.rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Alquiler no encontrado'
            });
        }
        
        // Validar fechas si se proporcionan
        if (fecha_inicio && fecha_fin) {
            const startDate = new Date(fecha_inicio);
            const endDate = new Date(fecha_fin);
            
            if (endDate <= startDate) {
                return res.status(400).json({
                    success: false,
                    message: 'La fecha de fin debe ser posterior a la fecha de inicio'
                });
            }
        }
        
        const result = await db.query(`
            UPDATE alquileres 
            SET 
                fecha_inicio = COALESCE($1, fecha_inicio),
                fecha_fin = COALESCE($2, fecha_fin),
                precio_pagado = COALESCE($3, precio_pagado)
            WHERE id = $4
            RETURNING *
        `, [fecha_inicio, fecha_fin, precio_pagado, id]);
        
        res.json({
            success: true,
            message: 'Alquiler actualizado exitosamente',
            data: result.rows[0]
        });
    } catch (error) {
        next(error);
    }
};

// Cancelar alquiler
const cancelRental = async (req, res, next) => {
    const client = await db.getClient();
    
    try {
        await client.query('BEGIN');
        
        const { id } = req.params;
        
        // Verificar que el alquiler existe y está activo
        const rentalCheck = await client.query(`
            SELECT * FROM alquileres WHERE id = $1
        `, [id]);
        
        if (rentalCheck.rows.length === 0) {
            await client.query('ROLLBACK');
            return res.status(404).json({
                success: false,
                message: 'Alquiler no encontrado'
            });
        }
        
        const rental = rentalCheck.rows[0];
        
        if (rental.estado === 'cancelado') {
            await client.query('ROLLBACK');
            return res.status(400).json({
                success: false,
                message: 'El alquiler ya está cancelado'
            });
        }
        
        // Cancelar el alquiler (esto activará el trigger para decrementar usuarios_actuales)
        const result = await client.query(`
            UPDATE alquileres 
            SET estado = 'cancelado'
            WHERE id = $1
            RETURNING *
        `, [id]);
        
        await client.query('COMMIT');
        
        res.json({
            success: true,
            message: 'Alquiler cancelado exitosamente',
            data: result.rows[0]
        });
        
    } catch (error) {
        await client.query('ROLLBACK');
        next(error);
    } finally {
        client.release();
    }
};

// Marcar alquileres vencidos
const markExpiredRentals = async (req, res, next) => {
    try {
        const result = await db.query(`
            UPDATE alquileres 
            SET estado = 'vencido'
            WHERE fecha_fin < CURRENT_DATE 
            AND estado = 'activo'
            RETURNING *
        `);
        
        res.json({
            success: true,
            message: `${result.rows.length} alquileres marcados como vencidos`,
            data: result.rows
        });
    } catch (error) {
        next(error);
    }
};

// Obtener alquileres vencidos
const getExpiredRentals = async (req, res, next) => {
    try {
        const result = await db.query(`
            SELECT 
                a.id,
                a.fecha_inicio,
                a.fecha_fin,
                a.estado,
                a.precio_pagado,
                p.nombre as producto_nombre,
                c.nombre as cliente_nombre,
                c.telefono as cliente_telefono,
                CURRENT_DATE - a.fecha_fin as dias_vencido
            FROM alquileres a
            JOIN productos p ON a.producto_id = p.id
            JOIN clientes c ON a.cliente_id = c.id
            WHERE a.fecha_fin < CURRENT_DATE 
            AND a.estado IN ('activo', 'vencido')
            ORDER BY a.fecha_fin ASC
        `);
        
        res.json({
            success: true,
            data: result.rows,
            count: result.rows.length
        });
    } catch (error) {
        next(error);
    }
};

// Obtener estadísticas de alquileres
const getRentalStats = async (req, res, next) => {
    try {
        const stats = await db.query(`
            SELECT 
                COUNT(*) as total_alquileres,
                COUNT(CASE WHEN estado = 'activo' THEN 1 END) as activos,
                COUNT(CASE WHEN estado = 'vencido' THEN 1 END) as vencidos,
                COUNT(CASE WHEN estado = 'cancelado' THEN 1 END) as cancelados,
                SUM(precio_pagado) as ingresos_totales,
                AVG(precio_pagado) as precio_promedio
            FROM alquileres
        `);
        
        res.json({
            success: true,
            data: stats.rows[0]
        });
    } catch (error) {
        next(error);
    }
};

module.exports = {
    getAllRentals,
    getRentalById,
    createRental,
    updateRental,
    cancelRental,
    markExpiredRentals,
    getExpiredRentals,
    getRentalStats
};