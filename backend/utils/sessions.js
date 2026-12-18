function getSessionId(req) {
  if (req.user) return `user_${req.user.id}`;
  const sessionId = req.get('x-session-id');
  return sessionId && sessionId.length <= 128 && !sessionId.startsWith('user_')
    ? sessionId
    : 'default-session';
}

module.exports = { getSessionId };
