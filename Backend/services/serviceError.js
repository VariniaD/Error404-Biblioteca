class ServiceError extends Error {
  constructor(status, payload) {
    super(payload?.error || payload?.message || 'Service error');
    this.name = 'ServiceError';
    this.status = status;
    this.payload = payload;
  }
}

module.exports = ServiceError;
