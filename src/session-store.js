// Maps Discord user ID → Goose session ID
const sessions = new Map();

export const sessionStore = {
  get(userId) {
    return sessions.get(userId);
  },
  
  set(userId, sessionId) {
    sessions.set(userId, sessionId);
  },
  
  delete(userId) {
    sessions.delete(userId);
  },
  
  has(userId) {
    return sessions.has(userId);
  },
};
