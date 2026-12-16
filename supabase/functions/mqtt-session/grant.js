export function mqttGrant(user, profile, controller, membership, now = Math.floor(Date.now()/1000)) {
  if (!user?.id || user.is_anonymous || profile?.id !== user.id || profile.approved !== true)
    throw Error('An approved account is required');
  if (!controller?.tenant_id || !['unclaimed','installed'].includes(controller.status) ||
      membership?.user_id !== user.id || membership.controller_id !== controller.id)
    throw Error('Controller membership is required');
  const tenantId=controller.tenant_id.replaceAll('-','');
  // Keep the MQTT namespace stable when homeowners/installers change.
  const userId=controller.id.replaceAll('-','');
  const deviceId=controller.serial;
  if (![tenantId,userId,deviceId].every(part=>/^[A-Za-z0-9_-]{1,32}$/.test(part)))
    throw Error('Invalid controller topic identity');
  const base=`atea/${tenantId}/${userId}/${deviceId}`;
  return {
    tenantId,userId,deviceId,expiresAt:now+120,
    claims:{iss:'atea',aud:'atea-mqtt',sub:user.id,iat:now,exp:now+120,
      jti:crypto.randomUUID(),
      permissions:{publish:[`${base}/cmd`],subscribe:[`${base}/state`,`${base}/sensors`]}},
  };
}
