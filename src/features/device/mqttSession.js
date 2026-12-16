export function validateMqttSession(session, now=Date.now()/1000) {
  if (!session || !session.url?.startsWith('wss://') ||
      !session.username || !session.password ||
      !Number.isFinite(session.expiresAt) || session.expiresAt <= now+15 || session.expiresAt > now+300 ||
      ![session.tenantId,session.userId,session.deviceId].every(part=>typeof part==='string' && /^[A-Za-z0-9_-]{1,32}$/.test(part)))
    throw Error('The backend returned an invalid or expired broker session.');
  return session;
}
