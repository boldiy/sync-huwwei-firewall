/**
 * 获取华为云安全组列表（含安全组规则）
 * 用法：
 *   1. 配置 .env（AK/SK/REGION/PROJECT_ID）
 *   2. 若无 PROJECT_ID，先执行：npm run list-projects
 *   3. npm start
 */
require('dotenv').config();

const { BasicCredentials } = require('@huaweicloud/huaweicloud-sdk-core/auth/BasicCredentials');
const { VpcClient } = require('@huaweicloud/huaweicloud-sdk-vpc/v2/VpcClient');
const { VpcRegion } = require('@huaweicloud/huaweicloud-sdk-vpc/v2/VpcRegion');
const { ListSecurityGroupsRequest } = require('@huaweicloud/huaweicloud-sdk-vpc/v2/model/ListSecurityGroupsRequest');

function requireEnv(name) {
  const value = process.env[name];
  if (!value) {
    throw new Error(`缺少环境变量 ${name}，请在 .env 中配置`);
  }
  return value;
}

async function listSecurityGroups() {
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

  const request = new ListSecurityGroupsRequest();
  // 需要查询全部企业项目下的安全组时取消下一行注释
  // request.enterpriseProjectId = 'all_granted_eps';

  const result = await client.listSecurityGroups(request);
  const groups = result.securityGroups || result.security_groups || [];

  console.log(`区域: ${region}`);
  console.log(`项目: ${projectId}`);
  console.log(`共 ${groups.length} 个安全组\n`);

  for (const sg of groups) {
    const rules = sg.securityGroupRules || sg.security_group_rules || [];
    console.log('========================================');
    console.log(`名称: ${sg.name}`);
    console.log(`ID:   ${sg.id}`);
    console.log(`描述: ${sg.description || '-'}`);
    console.log(`VPC:  ${sg.vpcId || sg.vpc_id || '-'}`);
    console.log(`规则数: ${rules.length}`);

    for (const rule of rules) {
      const direction = rule.direction === 'ingress' ? '入方向' : '出方向';
      const protocol = rule.protocol || '全部';
      const port =
        rule.portRangeMin || rule.port_range_min
          ? `${rule.portRangeMin || rule.port_range_min}-${rule.portRangeMax || rule.port_range_max}`
          : '全部';
      const remote =
        rule.remoteIpPrefix ||
        rule.remote_ip_prefix ||
        rule.remoteGroupId ||
        rule.remote_group_id ||
        '-';
      console.log(
        `  - 规则ID:${rule.id} [${direction}] ${protocol} 端口:${port} 远端:${remote} 动作:${rule.action || 'allow'}`
      );
    }
  }

  // 同时输出完整 JSON，便于后续同步/落库
  return { region, projectId, security_groups: groups };
}

async function main() {
  try {
    const data = await listSecurityGroups();
    console.log('\n---------- 完整 JSON ----------');
    console.log(JSON.stringify(data, null, 2));
  } catch (err) {
    if (err.message && err.message.includes('HUAWEICLOUD_PROJECT_ID')) {
      console.error(err.message);
      console.error('请先执行: npm run list-projects ，把对应区域的项目 ID 写入 .env');
      process.exit(1);
    }
    console.error('获取安全组失败:', err.message || err);
    if (err.errorMsg) console.error(err.errorMsg);
    if (err.errorCode) console.error('错误码:', err.errorCode);
    if (err.httpStatusCode) console.error('HTTP 状态码:', err.httpStatusCode);
    process.exit(1);
  }
}

main();
