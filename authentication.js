// Fail-closed authentication placeholder.
function requireLogin(req,res,next){ return res.status(401).json({error:"Authentication is not configured."}); }
module.exports = { requireLogin };
