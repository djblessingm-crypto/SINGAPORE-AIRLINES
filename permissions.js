// Roles are policy definitions only. Never assign a role based on a browser-supplied value.
const permissions = {
  "Owner & Chairman": ["*"],
  "CFO": ["finance:read","finance:manage","reports:read"],
  "Pilot": ["flights:read","assignments:read"]
};
module.exports = { permissions };
