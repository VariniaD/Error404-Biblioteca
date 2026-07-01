const { Sequelize } = require('sequelize');

const sequelize = new Sequelize(
  process.env.DB_NAME     || 'biblioteca_xyz',
  process.env.DB_USER     || 'root',
  process.env.DB_PASSWORD || 'root123',
  {
    host:    process.env.DB_HOST || 'localhost',
    port:    process.env.DB_PORT || 3306,
    dialect: 'mysql',
    logging: process.env.NODE_ENV === 'development' ? console.log : false,
    define: {
      charset:   'utf8mb4',
      collate:   'utf8mb4_unicode_ci',
      timestamps: true,
    },
    pool: {
      max:     10,
      min:     0,
      acquire: 30000,
      idle:    10000,
    },
  }
);

module.exports = sequelize;
