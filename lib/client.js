/**
 * 创建华为云 VPC 客户端
 */
require('dotenv').config();

const { BasicCredentials } = require('@huaweicloud/huaweicloud-sdk-core/auth/BasicCredentials');
const { VpcClient } = require('@huaweicloud/huaweicloud-sdk-vpc/v2/VpcClient');
const { VpcRegion } = require('@huaweicloud/huaweicloud-sdk-vpc/v2/VpcRegion');

function requireEnv(name) {
  const value = process.env[name];
  if (!value) {
    throw new Error(`缺少环境变量 ${name}，请在 .env 中配置`);
  }
  return value;
}

function createVpcClient() {
  const ak = requireEnv('HUAWEICLOUD_SDK_AK');
  const sk = requireEnv('HUAWEICLOUD_SDK_SK');
  const region = requireEnv('HUAWEICLOUD_REGION');
  const projectId = requireEnv('HUAWEICLOUD_PROJECT_ID');

  const credentials = new BasicCredentials()
    .withAk(ak)
    .withSk(sk)
    .withProjectId(projectId);

  const client = VpcClient.newBuilder()
    .withCredential(credentials)
    .withRegion(VpcRegion.valueOf(region))
    .build();

  return { client, region, projectId };
}

/** 规范化 CIDR，如 1.2.3.4 -> 1.2.3.4/32 */
function normalizeCidr(ipOrCidr) {
  const s = String(ipOrCidr).trim();
  if (s.includes('/')) return s;
  return `${s}/32`;
}

module.exports = {
  requireEnv,
  createVpcClient,
  normalizeCidr,
};
