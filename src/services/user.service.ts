const User = require('../models/user');
const AppError = require('../utils/AppError');
const { createUser, revokeAllSessions } = require('./auth.service');

async function listUsers() {
  const users = await User.find().sort({ createdAt: 1 });
  return users.map((user) => user.toPublic());
}

async function createStaff(data) {
  return (await createUser(data)).toPublic();
}

async function setRole(targetId, role, actingUser) {
  // Stops an admin from locking themselves (and possibly everyone) out of admin features
  if (targetId === actingUser.id) {
    throw new AppError(400, 'You cannot change your own role', 'SELF_ROLE_CHANGE');
  }
  const user = await User.findByIdAndUpdate(targetId, { role }, { new: true, runValidators: true });
  if (!user) throw new AppError(404, 'User not found', 'NOT_FOUND');
  // Losing admin access signs them out of every device
  if (role !== 'admin') await revokeAllSessions(user._id);
  return user.toPublic();
}

module.exports = { listUsers, createStaff, setRole };
