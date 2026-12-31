const express = require('express');
const { isObjectIdOrHexString } = require('mongoose');
const auth = require('../middleware/auth');
const BloodRequest = require('../models/BloodRequest');
const router = express.Router();

router.use(auth, (req, res, next) => {
  if (!isObjectIdOrHexString(req.user.userId)) {
    return res.status(403).json({ message: 'User account required' });
  }
  next();
});

const allowed = (field, value) => BloodRequest.schema.path(field).enumValues.includes(value);

router.get('/', async (req, res, next) => {
  try {
    const filter = {};
    for (const field of ['status', 'bloodGroup']) {
      if (req.query[field] === undefined) continue;
      if (!allowed(field, req.query[field])) {
        return res.status(400).json({ message: 'Invalid ' + field });
      }
      filter[field] = req.query[field];
    }
    const rows = await BloodRequest.find(filter)
      .select('patientName bloodGroup units urgency hospital contactNumber requiredBy status createdAt')
      .sort({ createdAt: -1 });
    res.json(rows);
  } catch (error) { next(error); }
});

router.get('/my-requests', async (req, res, next) => {
  try {
    res.json(await BloodRequest.find({ requestedBy: req.user.userId }).sort({ createdAt: -1 }));
  } catch (error) { next(error); }
});

const nonempty = value => typeof value === 'string' && value.trim().length > 0;

router.post('/', async (req, res, next) => {
  try {
    const { patientName, bloodGroup, units, urgency = 'normal', hospital,
      contactNumber, requiredBy, description = '' } = req.body || {};
    const count = typeof units === 'string' && /^\d+$/.test(units) ? Number(units) : units;
    if (!Number.isSafeInteger(count) || count < 1) {
      return res.status(400).json({ message: 'Units must be a positive whole number' });
    }
    if (![patientName, hospital?.name, hospital?.address, contactNumber].every(nonempty)
      || !/^\+?[0-9]{7,15}$/.test(contactNumber.trim())
      || !allowed('bloodGroup', bloodGroup) || !allowed('urgency', urgency)
      || typeof description !== 'string') {
      return res.status(400).json({ message: 'Check patient, hospital, phone, blood group and urgency' });
    }
    if (!nonempty(requiredBy) || !Number.isFinite(Date.parse(requiredBy))
      || Date.parse(requiredBy) <= Date.now()) {
      return res.status(400).json({ message: 'Choose a future date and time' });
    }
    const request = await BloodRequest.create({
      requestedBy: req.user.userId, patientName: patientName.trim(), bloodGroup,
      units: count, urgency, hospital: { name: hospital.name.trim(), address: hospital.address.trim() },
      contactNumber: contactNumber.trim(), requiredBy, description: description.trim()
    });
    res.status(201).json({ success: true, message: 'Blood request created successfully', request });
  } catch (error) { next(error); }
});

// Only the bank portal handles approval and rejection.
async function cancel(req, res, next) {
  try {
    if (!isObjectIdOrHexString(req.params.id) || req.body?.status !== 'cancelled') {
      return res.status(400).json({ message: 'A valid request ID and cancelled status are required' });
    }
    const request = await BloodRequest.findOneAndUpdate(
      { _id: req.params.id, requestedBy: req.user.userId, status: 'pending' },
      { $set: { status: 'cancelled' } }, { new: true, runValidators: true }
    );
    if (!request) return res.status(404).json({ message: 'No matching pending request' });
    res.json({ message: 'Request cancelled', request });
  } catch (error) { next(error); }
}

router.put('/:id', cancel);
router.patch('/:id/status', cancel);
module.exports = router;
