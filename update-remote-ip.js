/**
 * 替换安全组规则中的远端 IP（华为云不支持直接改 remote_ip_prefix，采用删旧建新）
 *
 * 推荐用法（按规则 ID，无需记旧 IP）：
 *   node update-remote-ip.js --list [安全组名称]
 *   node update-remote-ip.js --id <规则ID> <新IP>
 *   node update-remote-ip.js --id <规则ID> --my-ip
 *
 * 兼容用法（按旧 IP）：
 *   node update-remote-ip.js <旧IP> <新IP> [安全组名称]
 *
 * 一键同步当前公网 IP：
 *   node sync-my-ip.js
 */
const { createVpcClient, normalizeCidr } = require('./lib/client');
const { fetchPublicIp } = require('./lib/public-ip');
const { ListSecurityGroupsRequest } = require('@huaweicloud/huaweicloud-sdk-vpc/v2/model/ListSecurityGroupsRequest');
const { DeleteSecurityGroupRuleRequest } = require('@huaweicloud/huaweicloud-sdk-vpc/v2/model/DeleteSecurityGroupRuleRequest');
const { CreateSecurityGroupRuleRequest } = require('@huaweicloud/huaweicloud-sdk-vpc/v2/model/CreateSecurityGroupRuleRequest');
const { CreateSecurityGroupRuleRequestBody } = require('@huaweicloud/huaweicloud-sdk-vpc/v2/model/CreateSecurityGroupRuleRequestBody');
const { CreateSecurityGroupRuleOption } = require('@huaweicloud/huaweicloud-sdk-vpc/v2/model/CreateSecurityGroupRuleOption');

function getRules(sg) {
  return sg.securityGroupRules || sg.security_group_rules || [];
}

function getRemoteIp(rule) {
  return rule.remoteIpPrefix || rule.remote_ip_prefix || null;
}

function formatRuleLine(rule) {
  const direction = rule.direction === 'ingress' ? '入方向' : '出方向';
  const protocol = rule.protocol || '全部';
  const portMin = rule.portRangeMin ?? rule.port_range_min;
  const portMax = rule.portRangeMax ?? rule.port_range_max;
  const port = portMin != null ? `${portMin}-${portMax}` : '全部';
  const remote =
    getRemoteIp(rule) ||
    rule.remoteGroupId ||
    rule.remote_group_id ||
    '-';
  return `[${direction}] ${protocol} 端口:${port} 远端:${remote}`;
}

async function loadGroups(client, sgNameFilter) {
  const listResult = await client.listSecurityGroups(new ListSecurityGroupsRequest());
  let groups = listResult.securityGroups || listResult.security_groups || [];

  if (sgNameFilter) {
    groups = groups.filter((sg) => sg.name === sgNameFilter);
    if (groups.length === 0) {
      throw new Error(`未找到名为 "${sgNameFilter}" 的安全组`);
    }
  }
  return groups;
}

function findRuleById(groups, ruleId) {
  for (const sg of groups) {
    for (const rule of getRules(sg)) {
      if (rule.id === ruleId) {
        return { sg, rule };
      }
    }
  }
  return null;
}

/** 是否为「单机/网段 IP 白名单」类规则（有 remote_ip_prefix，且不是 0.0.0.0/0） */
function isWhitelistIpRule(rule) {
  const ip = getRemoteIp(rule);
  if (!ip) return false;
  if (ip === '0.0.0.0/0' || ip === '::/0') return false;
  return true;
}

async function listRules(sgNameFilter) {
  const { client, region, projectId } = createVpcClient();
  const groups = await loadGroups(client, sgNameFilter);

  console.log(`区域: ${region}`);
  console.log(`项目: ${projectId}`);
  console.log(`提示: 用规则 ID 替换 IP → node update-remote-ip.js --id <规则ID> <新IP>`);
  console.log(`      或同步本机公网 IP → node sync-my-ip.js\n`);

  for (const sg of groups) {
    const rules = getRules(sg);
    const whitelist = rules.filter(isWhitelistIpRule);

    console.log('========================================');
    console.log(`安全组: ${sg.name}`);
    console.log(`安全组ID: ${sg.id}`);
    console.log(`可替换的 IP 白名单规则 (${whitelist.length}):`);

    if (whitelist.length === 0) {
      console.log('  (无)');
    } else {
      for (const rule of whitelist) {
        console.log(`  规则ID: ${rule.id}`);
        console.log(`    ${formatRuleLine(rule)}`);
      }
    }
    console.log('');
  }
}

async function replaceRule(client, sg, rule, newCidr) {
  const oldCidr = getRemoteIp(rule);
  const direction = rule.direction;
  const protocol = rule.protocol;
  const ethertype = rule.ethertype || rule.etherType || 'IPv4';
  const description = rule.description || '';
  const portMin = rule.portRangeMin ?? rule.port_range_min;
  const portMax = rule.portRangeMax ?? rule.port_range_max;
  const remoteGroupId = rule.remoteGroupId || rule.remote_group_id;
  const remoteAddressGroupId = rule.remoteAddressGroupId || rule.remote_address_group_id;

  console.log(`安全组: ${sg.name} (${sg.id})`);
  console.log(`  删除旧规则: ${rule.id}`);
  console.log(`    ${formatRuleLine(rule)}`);

  await client.deleteSecurityGroupRule(new DeleteSecurityGroupRuleRequest(rule.id));

  const option = new CreateSecurityGroupRuleOption(sg.id, direction)
    .withEthertype(ethertype)
    .withRemoteIpPrefix(newCidr);

  if (description) option.withDescription(description);
  if (protocol) option.withProtocol(protocol);
  if (portMin != null) option.withPortRangeMin(portMin);
  if (portMax != null) option.withPortRangeMax(portMax);
  if (remoteGroupId) option.withRemoteGroupId(remoteGroupId);
  if (remoteAddressGroupId) option.withRemoteAddressGroupId(remoteAddressGroupId);

  const createReq = new CreateSecurityGroupRuleRequest().withBody(
    new CreateSecurityGroupRuleRequestBody(option)
  );
  const created = await client.createSecurityGroupRule(createReq);
  const newRule = created.securityGroupRule || created.security_group_rule || created;

  console.log(`  已创建新规则: ${newRule.id || '(ok)'}`);
  console.log(`    [${direction === 'ingress' ? '入方向' : '出方向'}] ${protocol || '全部'} 远端:${newCidr}`);
  console.log(`  变更: ${oldCidr || '-'} -> ${newCidr}`);
  console.log('');

  return newRule;
}

/**
 * 按规则 ID 替换远端 IP
 * @returns {{ skipped: boolean, oldRuleId: string, newRuleId: string, oldCidr: string, newCidr: string }}
 */
async function updateByRuleId(ruleId, newIp) {
  const newCidr = normalizeCidr(newIp);
  const { client, region, projectId } = createVpcClient();

  console.log(`区域: ${region}`);
  console.log(`项目: ${projectId}`);
  console.log(`按规则ID替换: ${ruleId} -> ${newCidr}\n`);

  const groups = await loadGroups(client);
  const found = findRuleById(groups, ruleId);
  if (!found) {
    throw new Error(`未找到规则 ID: ${ruleId}，可先执行: node update-remote-ip.js --list`);
  }

  const oldCidr = getRemoteIp(found.rule);
  if (!oldCidr) {
    throw new Error('该规则没有 remote_ip_prefix（可能是安全组互信规则），无法按 IP 替换');
  }

  if (oldCidr === newCidr) {
    console.log(`当前规则已是 ${newCidr}，无需修改`);
    return {
      skipped: true,
      oldRuleId: ruleId,
      newRuleId: ruleId,
      oldCidr,
      newCidr,
    };
  }

  const newRule = await replaceRule(client, found.sg, found.rule, newCidr);
  console.log('替换完成');
  return {
    skipped: false,
    oldRuleId: ruleId,
    newRuleId: newRule.id,
    oldCidr,
    newCidr,
  };
}

async function updateByOldIp(oldIp, newIp, sgNameFilter) {
  const oldCidr = normalizeCidr(oldIp);
  const newCidr = normalizeCidr(newIp);
  const { client, region, projectId } = createVpcClient();

  console.log(`区域: ${region}`);
  console.log(`项目: ${projectId}`);
  console.log(`替换: ${oldCidr} -> ${newCidr}`);
  if (sgNameFilter) console.log(`安全组过滤: ${sgNameFilter}`);
  console.log('');

  const groups = await loadGroups(client, sgNameFilter);
  const matches = [];
  for (const sg of groups) {
    for (const rule of getRules(sg)) {
      if (getRemoteIp(rule) === oldCidr) {
        matches.push({ sg, rule });
      }
    }
  }

  if (matches.length === 0) {
    throw new Error(`未找到远端为 ${oldCidr} 的安全组规则，可先执行: node update-remote-ip.js --list`);
  }

  console.log(`找到 ${matches.length} 条匹配规则，开始替换...\n`);
  for (const { sg, rule } of matches) {
    await replaceRule(client, sg, rule, newCidr);
  }
  console.log('替换完成');
}

function printUsage() {
  console.error(`用法:
  # 1) 先列出可替换的规则（含规则 ID）
  node update-remote-ip.js --list [安全组名称]

  # 2) 按规则 ID 改 IP
  node update-remote-ip.js --id <规则ID> <新IP>
  node update-remote-ip.js --id <规则ID> --my-ip

  # 3) 一键同步当前公网 IP（推荐）
  node sync-my-ip.js
  node sync-my-ip.js <规则ID>

  # 4) 按旧 IP 改（兼容）
  node update-remote-ip.js <旧IP> <新IP> [安全组名称]`);
}

async function main() {
  const args = process.argv.slice(2);

  try {
    if (args[0] === '--list' || args[0] === '-l') {
      await listRules(args[1]);
      return;
    }

    if (args[0] === '--id' || args[0] === '-i') {
      const ruleId = args[1];
      let newIp = args[2];
      if (!ruleId || !newIp) {
        printUsage();
        process.exit(1);
      }
      if (newIp === '--my-ip') {
        newIp = await fetchPublicIp();
        console.log(`检测到公网 IP: ${newIp}\n`);
      }
      await updateByRuleId(ruleId, newIp);
      return;
    }

    const [oldIp, newIp, sgName] = args;
    if (!oldIp || !newIp) {
      printUsage();
      process.exit(1);
    }
    await updateByOldIp(oldIp, newIp, sgName);
  } catch (err) {
    console.error('操作失败:', err.message || err);
    if (err.errorMsg) console.error(err.errorMsg);
    if (err.errorCode) console.error('错误码:', err.errorCode);
    if (err.httpStatusCode) console.error('HTTP 状态码:', err.httpStatusCode);
    process.exit(1);
  }
}

if (require.main === module) {
  main();
}

module.exports = {
  updateByRuleId,
  listRules,
  getRemoteIp,
};
