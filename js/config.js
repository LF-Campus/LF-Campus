const tunnelHost = window.location.hostname;
const tunnelMatch = tunnelHost.match(/^(.+)-(?:5500|8765)(\.uks1\.devtunnels\.ms)$/);

if (tunnelMatch) {
  window.EC_API_URL = `https://${tunnelMatch[1]}-3000${tunnelMatch[2]}/api`;
}
