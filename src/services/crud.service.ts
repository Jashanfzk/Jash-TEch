const AppError = require('../utils/AppError');

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// '-price' -> { price: -1, _id: -1 }. _id breaks ties so pages never overlap.
function toSort(sort) {
  const direction = sort.startsWith('-') ? -1 : 1;
  return { [sort.replace(/^-/, '')]: direction, _id: direction };
}

// Products and services behave the same way, so one generic service handles both.
// Options:
//   label         singular name used in error messages ("product")
//   searchFields  fields matched by ?q=
//   filterFields  exact-match filters allowed in the query (e.g. category, active)
//   buildFilter   optional (filters) => extra MongoDB conditions for computed filters
function createCrudService(Model, { label, searchFields, filterFields = [], buildFilter = (_filters) => ({}) }) {
  // Admins can change anything; everyone else only what they created
  function assertCanModify(doc, user) {
    if (user.role === 'admin') return;
    if (!doc.createdBy || !doc.createdBy.equals(user.id)) {
      throw new AppError(403, `You can only change ${label}s you created`, 'FORBIDDEN');
    }
  }

  async function findOr404(id) {
    const doc = await Model.findById(id);
    if (!doc) throw new AppError(404, `${label[0].toUpperCase()}${label.slice(1)} not found`, 'NOT_FOUND');
    return doc;
  }

  return {
    async list({ page, limit, q, sort, ...filters }) {
      const query: Record<string, any> = buildFilter(filters);
      for (const field of filterFields) {
        if (filters[field] !== undefined) query[field] = filters[field];
      }
      if (q) {
        const pattern = new RegExp(escapeRegex(q), 'i');
        query.$or = searchFields.map((field) => ({ [field]: pattern }));
      }

      const [data, total] = await Promise.all([
        Model.find(query)
          .sort(toSort(sort))
          .skip((page - 1) * limit)
          .limit(limit)
          .populate('createdBy', 'name')
          .lean(),
        Model.countDocuments(query),
      ]);
      return { data, page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) };
    },

    async get(id) {
      return (await findOr404(id)).populate('createdBy', 'name');
    },

    async create(data, user) {
      return Model.create({ ...data, createdBy: user.id });
    },

    async update(id, data, user) {
      const doc = await findOr404(id);
      assertCanModify(doc, user);
      doc.set(data);
      return doc.save();
    },

    async remove(id, user) {
      const doc = await findOr404(id);
      assertCanModify(doc, user);
      await doc.deleteOne();
    },
  };
}

module.exports = { createCrudService };
