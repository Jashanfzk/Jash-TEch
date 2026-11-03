const mongoose = require('mongoose');
const catalogService = require('../services/catalog.service');
const userService = require('../services/user.service');

async function health(req, res) {
  const dbUp = mongoose.connection.readyState === 1;
  res.status(dbUp ? 200 : 503).json({
    status: dbUp ? 'ok' : 'degraded',
    database: dbUp ? 'up' : 'down',
    uptimeSeconds: Math.round(process.uptime()),
  });
}

async function stats(req, res) {
  res.json(await catalogService.getStats());
}

async function listUsers(req, res) {
  res.json(await userService.listUsers());
}

async function createStaff(req, res) {
  res.status(201).json(await userService.createStaff(req.valid.body));
}

async function setUserRole(req, res) {
  res.json(await userService.setRole(req.valid.params.id, req.valid.body.role, req.user));
}

module.exports = { health, stats, listUsers, createStaff, setUserRole };
