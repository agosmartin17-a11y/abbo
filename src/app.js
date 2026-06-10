require('dotenv').config();
const path = require('path');
const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('./db');

const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: false }));
app.use(express.static(path.join(__dirname, '..', 'public')));

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'public', 'index.html'));
});

app.post('/api/register', async (req, res) => {
  try {
    const { nombre, apellido, email, password, grupo, ciudad } = req.body;
    if (!nombre || !apellido || !email || !password || !grupo || !ciudad) {
      return res.status(400).json({ error: 'Todos los campos son obligatorios' });
    }

    const existing = await db.query('SELECT id FROM users WHERE email = ?', [email]);
    if (existing.length > 0) {
      return res.status(409).json({ error: 'El correo ya está registrado' });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const result = await db.query(
      'INSERT INTO users (nombre, apellido, email, password, blood_group, city) VALUES (?, ?, ?, ?, ?, ?)',
      [nombre, apellido, email, hashedPassword, grupo, ciudad]
    );

    const user = {
      id: Number(result.insertId),
      nombre,
      apellido,
      email,
      blood_group: grupo,
      city: ciudad,
      role: 'user',
    };

    res.status(201).json({ ok: true, user });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Error al registrar el usuario' });
  }
});

app.post('/api/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ error: 'Correo y contraseña son obligatorios' });
    }

    const rows = await db.query('SELECT * FROM users WHERE email = ?', [email]);
    const user = rows[0];
    if (!user) {
      return res.status(401).json({ error: 'Usuario o contraseña incorrectos' });
    }

    const passwordMatch = await bcrypt.compare(password, user.password);
    if (!passwordMatch) {
      return res.status(401).json({ error: 'Usuario o contraseña incorrectos' });
    }

    res.json({
      ok: true,
      user: {
        id: Number(user.id),
        nombre: user.nombre,
        apellido: user.apellido,
        email: user.email,
        blood_group: user.blood_group,
        city: user.city,
        role: user.role || 'user',
      },
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Error al iniciar sesión' });
  }
});

// Endpoint para resetear la contraseña del admin (útil en desarrollo)
app.post('/api/admin/reset-admin-password', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!password) {
      return res.status(400).json({ error: 'password es requerido' });
    }

    const targetEmail = email && email.trim() ? email.trim() : 'admin@abbo.com';
    const rows = await db.query('SELECT id FROM users WHERE email = ?', [targetEmail]);
    const user = rows[0];
    if (!user) {
      return res.status(404).json({ error: 'Usuario no encontrado' });
    }

    const hash = await bcrypt.hash(password, 10);
    await db.query('UPDATE users SET password = ? WHERE id = ?', [hash, user.id]);

    res.json({ ok: true, message: 'Contraseña actualizada correctamente', email: targetEmail });
  } catch (error) {
    console.error('Error reset admin password:', error);
    res.status(500).json({ error: 'Error al resetear la contraseña' });
  }
});

app.get('/ping', (req, res) => {
  res.send('pong');
});

app.get('/api/admin/users', async (req, res) => {
  try {
    const users = await db.query(
      'SELECT id, nombre, apellido, email, blood_group, city, role, created_at FROM users ORDER BY created_at DESC'
    );
    res.json({ ok: true, users });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Error al obtener la lista de usuarios' });
  }
});

app.get('/api/admin/centers', async (req, res) => {
  try {
    const centers = await db.query(
      'SELECT id, name, address, phone, created_at FROM donation_centers ORDER BY created_at DESC'
    );
    res.json({ ok: true, centers });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Error al obtener los centros de donación' });
  }
});

app.post('/api/admin/centers', async (req, res) => {
  try {
    const { name, address, phone } = req.body;
    if (!name) {
      return res.status(400).json({ error: 'El nombre del centro es obligatorio' });
    }

    const result = await db.query(
      'INSERT INTO donation_centers (name, address, phone) VALUES (?, ?, ?)',
      [name, address, phone]
    );

    const [center] = await db.query(
      'SELECT id, name, address, phone, created_at FROM donation_centers WHERE id = ?',
      [result.insertId]
    );

    res.status(201).json({ ok: true, center });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Error al crear el centro de donación' });
  }
});

app.get('/api/requests', async (req, res) => {
  try {
    const { userId } = req.query;
    if (!userId) {
      return res.status(400).json({ error: 'userId es requerido' });
    }

    const requests = await db.query(
      'SELECT id, user_id, hospital, blood_group, status, notes, created_at FROM requests WHERE user_id = ? ORDER BY created_at DESC',
      [userId]
    );
    res.json({ ok: true, requests });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Error al obtener las solicitudes del usuario' });
  }
});

app.get('/api/admin/requests', async (req, res) => {
  try {
    const requests = await db.query(
      'SELECT r.id, r.hospital, r.blood_group, r.status, r.notes, r.created_at, u.id AS user_id, u.nombre, u.apellido, u.email FROM requests r JOIN users u ON r.user_id = u.id ORDER BY r.created_at DESC'
    );
    res.json({ ok: true, requests });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Error al obtener las solicitudes' });
  }
});

app.put('/api/admin/requests/:id/cancel', async (req, res) => {
  try {
    const { id } = req.params;
    const [request] = await db.query('SELECT id, status FROM requests WHERE id = ?', [id]);
    if (!request) {
      return res.status(404).json({ error: 'Solicitud no encontrada' });
    }

    if (request.status === 'rechazado') {
      return res.status(400).json({ error: 'La solicitud ya fue anulada' });
    }

    await db.query('UPDATE requests SET status = ? WHERE id = ?', ['rechazado', id]);
    res.json({ ok: true, message: 'Solicitud anulada correctamente' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Error al anular la solicitud' });
  }
});

app.get('/api/user/donations', async (req, res) => {
  try {
    const { userId } = req.query;
    if (!userId) {
      return res.status(400).json({ error: 'userId es requerido' });
    }

    const donations = await db.query(
      'SELECT id, date, blood_group, location, notes FROM donations WHERE user_id = ? ORDER BY date DESC',
      [userId]
    );

    res.json({ ok: true, donations });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Error al obtener el historial de donaciones' });
  }
});

app.get('/api/user/profile', async (req, res) => {
  try {
    const { userId } = req.query;
    if (!userId) {
      return res.status(400).json({ error: 'userId es requerido' });
    }

    const rows = await db.query(
      'SELECT id, nombre, apellido, email, blood_group, city, address, phone, role FROM users WHERE id = ?',
      [userId]
    );
    const user = rows[0];
    if (!user) {
      return res.status(404).json({ error: 'Usuario no encontrado' });
    }

    res.json({ ok: true, user });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Error al obtener el perfil del usuario' });
  }
});

app.put('/api/user/profile', async (req, res) => {
  try {
    const { userId, nombre, apellido, email, blood_group, city, address, phone } = req.body;
    if (!userId || !nombre || !apellido || !email) {
      return res.status(400).json({ error: 'userId, nombre, apellido y email son obligatorios' });
    }

    const existingEmail = await db.query('SELECT id FROM users WHERE email = ? AND id != ?', [email, userId]);
    if (existingEmail.length > 0) {
      return res.status(409).json({ error: 'El correo ya está en uso' });
    }

    await db.query(
      'UPDATE users SET nombre = ?, apellido = ?, email = ?, blood_group = ?, city = ?, address = ?, phone = ? WHERE id = ?',
      [nombre, apellido, email, blood_group, city, address, phone, userId]
    );

    const [updatedUser] = await db.query(
      'SELECT id, nombre, apellido, email, blood_group, city, address, phone, role FROM users WHERE id = ?',
      [userId]
    );

    res.json({ ok: true, user: updatedUser });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Error al actualizar el perfil' });
  }
});

app.post('/api/requests', async (req, res) => {
  try {
    const { user_id, hospital, blood_group, notes } = req.body;
    if (!user_id || !hospital) {
      return res.status(400).json({ error: 'user_id y hospital son obligatorios' });
    }

    const result = await db.query(
      'INSERT INTO requests (user_id, hospital, blood_group, notes) VALUES (?, ?, ?, ?)',
      [user_id, hospital, blood_group, notes]
    );

    res.status(201).json({
      ok: true,
      request: {
        id: Number(result.insertId),
        user_id,
        hospital,
        blood_group,
        status: 'pendiente',
        notes,
      },
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Error al crear la solicitud' });
  }
});

app.get('/api/users/search', async (req, res) => {
  try {
    const { q } = req.query;
    let query = 'SELECT id, nombre, apellido, email, blood_group, city FROM users';
    const params = [];

    if (q && q.trim()) {
      const searchTerm = `%${q.trim()}%`;
      query += ' WHERE nombre LIKE ? OR apellido LIKE ? OR email LIKE ?';
      params.push(searchTerm, searchTerm, searchTerm);
    }

    query += ' ORDER BY nombre ASC LIMIT 50';
    const users = await db.query(query, params);
    res.json({ ok: true, users });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Error al buscar usuarios' });
  }
});

app.get('/api/admin/donations', async (req, res) => {
  try {
    const donations = await db.query(
      'SELECT d.id, d.date, d.blood_group, d.location, d.notes, d.request_id, u.nombre AS donor_nombre, u.apellido AS donor_apellido, p.nombre AS pacient_nombre, p.apellido AS pacient_apellido FROM donations d JOIN users u ON d.user_id = u.id LEFT JOIN users p ON d.pacient_id = p.id ORDER BY d.date DESC'
    );
    res.json({ ok: true, donations });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Error al obtener donaciones' });
  }
});

app.post('/api/donation/record', async (req, res) => {
  try {
    const { requestId, donorId, pacientId, donationDate, location, notes } = req.body;
    if (!requestId || !donorId || !pacientId || !donationDate) {
      return res.status(400).json({ error: 'requestId, donorId, pacientId y donationDate son obligatorios' });
    }

    const [request] = await db.query('SELECT * FROM requests WHERE id = ?', [requestId]);
    if (!request) {
      return res.status(404).json({ error: 'Solicitud no encontrada' });
    }

    const [pacient] = await db.query('SELECT id FROM users WHERE id = ?', [pacientId]);
    if (!pacient) {
      return res.status(404).json({ error: 'Paciente no encontrado' });
    }

    const bloodGroup = request.blood_group;
    const result = await db.query(
      'INSERT INTO donations (user_id, pacient_id, date, blood_group, location, notes, request_id) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [donorId, pacientId, donationDate, bloodGroup, location, notes, requestId]
    );

    await db.query('UPDATE requests SET status = ? WHERE id = ?', ['aprobado', requestId]);

    const [newDonation] = await db.query(
      'SELECT d.id, d.date, d.blood_group, d.location, d.notes, d.request_id, u.nombre AS donor_nombre, u.apellido AS donor_apellido, p.nombre AS pacient_nombre, p.apellido AS pacient_apellido FROM donations d JOIN users u ON d.user_id = u.id JOIN users p ON d.pacient_id = p.id WHERE d.id = ?',
      [result.insertId]
    );

    res.status(201).json({
      ok: true,
      donation: newDonation || {
        id: Number(result.insertId),
        user_id: donorId,
        pacient_id: pacientId,
        date: donationDate,
        blood_group: bloodGroup,
        location,
        notes,
        request_id: requestId,
      },
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Error al registrar la donación' });
  }
});

app.get('/api/admin/pending-requests', async (req, res) => {
  try {
    const requests = await db.query(
      'SELECT r.id, r.hospital, r.blood_group, r.status, r.notes, r.created_at, u.id AS user_id, u.nombre, u.apellido, u.email, u.blood_group AS donor_blood_group FROM requests r JOIN users u ON r.user_id = u.id WHERE r.status = ? ORDER BY r.created_at DESC',
      ['pendiente']
    );
    res.json({ ok: true, requests });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Error al obtener solicitudes pendientes' });
  }
});

app.get('/api/requests/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const [request] = await db.query(
      'SELECT r.id, r.hospital, r.blood_group, r.status, r.notes, r.created_at, u.id AS user_id, u.nombre, u.apellido, u.email, u.city, u.phone FROM requests r JOIN users u ON r.user_id = u.id WHERE r.id = ?',
      [id]
    );

    if (!request) {
      return res.status(404).json({ error: 'Solicitud no encontrada' });
    }

    res.json({ ok: true, request });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Error al obtener la solicitud' });
  }
});

app.get('/db-test', async (req, res) => {
  try {
    const rows = await db.query('SELECT 1 AS result');
    res.json({ ok: true, result: rows });
  } catch (error) {
    console.error(error);
    res.status(500).json({ ok: false, error: error.message });
  }
});

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Error interno del servidor' });
});

async function initDb() {
  await db.query(`
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      nombre VARCHAR(100) NOT NULL,
      apellido VARCHAR(100) NOT NULL,
      email VARCHAR(255) NOT NULL UNIQUE,
      password VARCHAR(255) NOT NULL,
      blood_group VARCHAR(10),
      city VARCHAR(100),
      role VARCHAR(20) NOT NULL DEFAULT 'user',
      address VARCHAR(255),
      phone VARCHAR(50),
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // Ensure columns exist on older installations
  await db.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS address VARCHAR(255)`);
  await db.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS phone VARCHAR(50)`);
  await db.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS role VARCHAR(20) NOT NULL DEFAULT 'user'`);

  await db.query(`
    CREATE TABLE IF NOT EXISTS requests (
      id SERIAL PRIMARY KEY,
      user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      hospital VARCHAR(255) NOT NULL,
      blood_group VARCHAR(10),
      status VARCHAR(20) NOT NULL DEFAULT 'pendiente',
      notes TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await db.query(`
    CREATE TABLE IF NOT EXISTS donations (
      id SERIAL PRIMARY KEY,
      user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      pacient_id INT REFERENCES users(id) ON DELETE SET NULL,
      date DATE NOT NULL,
      blood_group VARCHAR(10),
      location VARCHAR(255),
      notes TEXT,
      request_id INT REFERENCES requests(id) ON DELETE SET NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await db.query(`
    CREATE TABLE IF NOT EXISTS donation_centers (
      id SERIAL PRIMARY KEY,
      name VARCHAR(255) NOT NULL,
      address VARCHAR(255),
      phone VARCHAR(50),
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);

  const [admin] = await db.query('SELECT id FROM users WHERE email = ?', ['admin@abbo.com']);
  if (!admin) {
    const passwordHash = await bcrypt.hash('Admin123!', 10);
    await db.query(
      'INSERT INTO users (nombre, apellido, email, password, blood_group, city, role) VALUES (?, ?, ?, ?, ?, ?, ?)',
      ['Admin', 'Abbo', 'admin@abbo.com', passwordHash, 'O+', 'Ciudad', 'admin']
    );
    console.log('Admin inicial creado: admin@abbo.com / Admin123!');
  }
}

initDb()
  .then(() => {
    const port = process.env.PORT || 3000;
    app.listen(port, () => {
      console.log(`Servidor Abbo escuchando en http://localhost:${port}`);
    });
  })
  .catch((error) => {
    console.error('No se pudo inicializar la base de datos', error);
    process.exit(1);
  });
