const https = require('https');

const IP_SERVICES = [
  'https://api.ipify.org',
  'https://ifconfig.me/ip',
  'https://icanhazip.com',
];

function fetchText(url, timeoutMs = 8000) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, { timeout: timeoutMs }, (res) => {
      if (res.statusCode && res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        fetchText(res.headers.location, timeoutMs).then(resolve, reject);
        res.resume();
        return;
      }
      if (res.statusCode !== 200) {
        reject(new Error(`HTTP ${res.statusCode} from ${url}`));
        res.resume();
        return;
      }
      let data = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => {
        data += chunk;
      });
      res.on('end', () => resolve(data.trim()));
    });
    req.on('timeout', () => {
      req.destroy(new Error(`timeout: ${url}`));
    });
    req.on('error', reject);
  });
}

function isValidIpv4(ip) {
  return /^(\d{1,3}\.){3}\d{1,3}$/.test(ip) &&
    ip.split('.').every((n) => Number(n) >= 0 && Number(n) <= 255);
}

/**
 * 获取当前网络公网 IPv4
 */
async function fetchPublicIp() {
  const errors = [];
  for (const url of IP_SERVICES) {
    try {
      const ip = await fetchText(url);
      if (isValidIpv4(ip)) return ip;
      errors.push(`${url} => 无效响应: ${ip}`);
    } catch (err) {
      errors.push(`${url} => ${err.message}`);
    }
  }
  throw new Error(`获取公网 IP 失败:\n${errors.join('\n')}`);
}

module.exports = {
  fetchPublicIp,
  isValidIpv4,
};
