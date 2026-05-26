const MEMBER_PRIVATE_FIELDS = new Set(['학번', '이름']);
const MEMBER_SUMMARY_FIELDS = ['사용 결석계', '출석률', '분류'];
const MAX_ACTIVITY_FIELDS = 12;
const MAX_SCHEDULE_ROWS = 5;
const ATTENDANCE_DENOMINATOR = 7;
const ATTENDANCE_TARGET_RATES = {
  활동OB: 0.4,
  준회원: 0.7,
  정회원: 0.7,
};
const ATTENDANCE_TYPE_LABELS = {
  활동OB: '활동 올드비(활동OB)',
  준회원: '준회원',
  정회원: '정회원',
};
const ATTENDANCE_INCLUDED_STATUSES = new Set([
  '출석',
  '무단 지각',
  '무단 조퇴',
  '사전 통지 지각',
  '사전 통지 조퇴',
]);
const SCHEDULE_ACTIVITY_TYPES = new Set(['정기활동', '비정기활동']);

export const SHEET_INTENTS = Object.freeze({
  ATTENDANCE_RATE: 'attendanceRate',
  ABSENCE_USAGE: 'absenceUsage',
  MEMBER_SUMMARY: 'memberSummary',
  ATTENDANCE_PLAN: 'attendancePlan',
  UPCOMING_SCHEDULE: 'upcomingSchedule',
  SOURCE_INFO: 'sourceInfo',
});

function getValue(row, field) {
  return String(row?.[field] || '').trim();
}

function normalizeCompact(value) {
  return String(value || '').trim().replace(/\s/g, '');
}

function normalizeMemberType(value) {
  const compactType = normalizeCompact(value);

  if (compactType === '활동오비' || compactType === '활동올드비') {
    return '활동OB';
  }

  return compactType;
}

function hasAnyValue(row) {
  return Object.values(row).some((value) => String(value || '').trim() !== '');
}

function getAuthRequiredReply(authState) {
  if (authState === 'failed') {
    return '학번과 이름이 Members 시트와 일치하지 않습니다. 본인 정보를 다시 확인해주세요.';
  }

  return '본인 출석 정보 조회는 학번과 이름을 먼저 입력해야 합니다.';
}

function formatMissingValue(field) {
  return `${field} 정보가 비어 있습니다.`;
}

function getMemberActivityFields(member) {
  return Object.keys(member).filter((field) => {
    return !MEMBER_PRIVATE_FIELDS.has(field) && !MEMBER_SUMMARY_FIELDS.includes(field);
  });
}

function isAttendanceIncludedStatus(value) {
  const status = String(value || '').trim();

  return ATTENDANCE_INCLUDED_STATUSES.has(status) || status.startsWith('인정');
}

function isIrregularAttendanceIncludedStatus(value) {
  return String(value || '').trim() === '출석';
}

function answerMemberField(member, field) {
  const value = getValue(member, field);

  return value ? `${field}: ${value}` : formatMissingValue(field);
}

function getRequestKind(request) {
  return (
    getValue(request, '종류(결석/지각/조퇴)') ||
    getValue(request, '종류') ||
    getValue(request, 'type')
  );
}

function getRequestActivityName(request) {
  const activityName = (
    getValue(request, '활동명') ||
    getValue(request, '활동') ||
    getValue(request, 'name') ||
    getValue(request, 'activityName')
  );

  return activityName.replace(/\s*\(\d{4}[-./]\d{1,2}[-./]\d{1,2}\)\s*$/, '');
}

function isOwnRequest(request, member) {
  return (
    normalizeCompact(request['학번']) === normalizeCompact(member['학번']) &&
    normalizeCompact(request['이름']) === normalizeCompact(member['이름'])
  );
}

function getAbsenceRequestActivities(requests, member) {
  const seen = new Set();

  return requests
    .filter((request) => isOwnRequest(request, member))
    .filter((request) => normalizeCompact(getRequestKind(request)) === '결석')
    .map(getRequestActivityName)
    .filter(Boolean)
    .filter((activityName) => {
      if (seen.has(activityName)) {
        return false;
      }

      seen.add(activityName);

      return true;
    });
}

async function answerAbsenceUsage(member, getRequests) {
  const usage = getValue(member, '사용 결석계') || '정보 없음';
  const requests = await getRequests();
  const absenceActivities = getAbsenceRequestActivities(requests, member);
  const activitySection =
    absenceActivities.length > 0
      ? `결석계 제출 활동:\n${absenceActivities.map((activityName) => `- ${activityName}`).join('\n')}`
      : '결석계 제출 활동:\nRequests 시트 기준으로 제출된 결석계 활동이 없습니다.';

  return formatReadableSections([
    `사용 결석계: ${usage}`,
    activitySection,
  ]);
}

function answerMemberSummary(member) {
  const summaryLines = MEMBER_SUMMARY_FIELDS.map((field) => {
    const value = getValue(member, field) || '정보 없음';

    return `- ${field}: ${value}`;
  });
  const activityLines = getMemberActivityFields(member)
    .map((field) => {
      return { field, value: getValue(member, field) };
    })
    .filter((item) => item.value)
    .slice(0, MAX_ACTIVITY_FIELDS)
    .map((item) => `- ${item.field}: ${item.value}`);

  if (activityLines.length === 0) {
    return `Members 시트 기준 본인 정보입니다.\n${summaryLines.join('\n')}`;
  }

  return `Members 시트 기준 본인 정보입니다.\n${summaryLines.join('\n')}\n\n활동 기록:\n${activityLines.join('\n')}`;
}

function parseRate(value) {
  const rawValue = String(value || '').trim();

  if (!rawValue) {
    return null;
  }

  const numericValue = Number(rawValue.replace('%', ''));

  if (Number.isNaN(numericValue)) {
    return null;
  }

  return rawValue.includes('%') ? numericValue / 100 : numericValue;
}

function formatPercent(rate) {
  const percent = Math.round(rate * 1000) / 10;

  return `${Number.isInteger(percent) ? Math.trunc(percent) : percent}%`;
}

function getScheduleValue(row, field) {
  return String(row?.[field] || '').trim();
}

function getScheduleActivityType(row) {
  return normalizeCompact(getScheduleValue(row, 'type'));
}

function isAttendanceActivity(row) {
  return SCHEDULE_ACTIVITY_TYPES.has(getScheduleActivityType(row));
}

function parseDateParts(value) {
  const normalized = String(value || '')
    .trim()
    .replace(/\./g, '-')
    .replace(/\//g, '-')
    .replace(/\s+/g, '');
  const match = normalized.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);

  if (!match) {
    return null;
  }

  return {
    year: Number(match[1]),
    month: Number(match[2]),
    day: Number(match[3]),
  };
}

function parseTimeParts(value, endOfDay = false) {
  const fallback = endOfDay ? { hour: 23, minute: 59 } : { hour: 0, minute: 0 };
  const normalized = String(value || '').trim();

  if (!normalized) {
    return fallback;
  }

  const match = normalized.match(/^(\d{1,2})(?::(\d{1,2}))?/);

  if (!match) {
    return fallback;
  }

  return {
    hour: Number(match[1]),
    minute: Number(match[2] || 0),
  };
}

function toKoreanTimeTimestamp(dateValue, timeValue, endOfDay = false) {
  const dateParts = parseDateParts(dateValue);

  if (!dateParts) {
    return null;
  }

  const timeParts = parseTimeParts(timeValue, endOfDay);

  return Date.UTC(
    dateParts.year,
    dateParts.month - 1,
    dateParts.day,
    timeParts.hour - 9,
    timeParts.minute
  );
}

function getScheduleStartTimestamp(row) {
  return toKoreanTimeTimestamp(getScheduleValue(row, 'start date'), getScheduleValue(row, 'start time'));
}

function getScheduleFinishTimestamp(row) {
  const finishDate = getScheduleValue(row, 'finish date') || getScheduleValue(row, 'start date');
  const finishTime = getScheduleValue(row, 'finish time');

  return toKoreanTimeTimestamp(finishDate, finishTime, true);
}

function formatScheduleDate(row) {
  const startDate = getScheduleValue(row, 'start date');
  const finishDate = getScheduleValue(row, 'finish date');

  if (startDate && finishDate && finishDate !== startDate) {
    return `${startDate} - ${finishDate}`;
  }

  return startDate || finishDate || '날짜 미정';
}

function formatScheduleRow(row) {
  const name = getScheduleValue(row, 'name') || '이름 없는 일정';
  const location = getScheduleValue(row, 'location') || '장소 미정';
  const type = getScheduleValue(row, 'type');
  const suffix = type ? ` / ${type}` : '';

  return `- ${name}: ${formatScheduleDate(row)}, ${location}${suffix}`;
}

function formatReadableSections(sections) {
  return sections.filter(Boolean).join('\n\n');
}

function selectUpcomingActivityRows(schedule, now = Date.now()) {
  return schedule
    .filter(hasAnyValue)
    .filter(isAttendanceActivity)
    .map((row, index) => {
      return {
        row,
        index,
        startTimestamp: getScheduleStartTimestamp(row),
      };
    })
    .filter((item) => item.startTimestamp !== null && item.startTimestamp >= now)
    .sort((a, b) => a.startTimestamp - b.startTimestamp || a.index - b.index)
    .map((item) => item.row);
}

function selectUpcomingScheduleRows(schedule, now = Date.now()) {
  return schedule
    .filter(hasAnyValue)
    .filter(isAttendanceActivity)
    .map((row, index) => {
      return {
        row,
        index,
        startTimestamp: getScheduleStartTimestamp(row),
        finishTimestamp: getScheduleFinishTimestamp(row),
      };
    })
    .filter((item) => {
      const comparisonTimestamp = item.finishTimestamp || item.startTimestamp;

      return comparisonTimestamp !== null && comparisonTimestamp >= now;
    })
    .sort((a, b) => {
      const left = a.startTimestamp ?? Number.MAX_SAFE_INTEGER;
      const right = b.startTimestamp ?? Number.MAX_SAFE_INTEGER;

      return left - right || a.index - b.index;
    })
    .slice(0, MAX_SCHEDULE_ROWS)
    .map((item) => item.row);
}

async function answerUpcomingSchedule(getSchedule) {
  const schedule = await getSchedule();
  const rows = selectUpcomingScheduleRows(schedule);

  if (rows.length === 0) {
    return 'Schedule 시트 기준으로 남은 정기/비정기활동이 없습니다.';
  }

  return `Schedule 시트 기준 남은 정기/비정기활동입니다.\n${rows.map(formatScheduleRow).join('\n')}`;
}

function getAttendanceScore(member) {
  const fields = getMemberActivityFields(member);
  const regularFields = fields.slice(0, 7);
  const irregularFields = fields.slice(7);
  const regularScore = regularFields.filter((field) => isAttendanceIncludedStatus(member[field])).length;
  const irregularAttendanceCount = irregularFields.filter((field) => {
    return isIrregularAttendanceIncludedStatus(member[field]);
  }).length;

  return {
    currentPoints: regularScore + Math.trunc(irregularAttendanceCount / 2),
    irregularAttendanceCount,
  };
}

function findAttendancePlan({ currentPoints, irregularAttendanceCount, upcomingActivities, targetPoints }) {
  const remainingRegular = upcomingActivities.filter((row) => getScheduleActivityType(row) === '정기활동');
  const remainingIrregular = upcomingActivities.filter((row) => getScheduleActivityType(row) === '비정기활동');
  const neededPointCount = Math.max(0, targetPoints - currentPoints);

  if (neededPointCount === 0) {
    return {
      met: true,
      remainingRegular,
      remainingIrregular,
      neededPointCount,
    };
  }

  let bestPlan = null;

  for (let regularCount = 0; regularCount <= remainingRegular.length; regularCount += 1) {
    for (let irregularCount = 0; irregularCount <= remainingIrregular.length; irregularCount += 1) {
      const irregularPointGain =
        Math.trunc((irregularAttendanceCount + irregularCount) / 2) -
        Math.trunc(irregularAttendanceCount / 2);
      const pointGain = regularCount + irregularPointGain;

      if (pointGain < neededPointCount) {
        continue;
      }

      const totalAttendanceCount = regularCount + irregularCount;

      if (
        !bestPlan ||
        totalAttendanceCount < bestPlan.totalAttendanceCount ||
        (totalAttendanceCount === bestPlan.totalAttendanceCount && regularCount > bestPlan.regularCount)
      ) {
        bestPlan = {
          regularCount,
          irregularCount,
          totalAttendanceCount,
          pointGain,
        };
      }
    }
  }

  return {
    met: false,
    bestPlan,
    remainingRegular,
    remainingIrregular,
    neededPointCount,
  };
}

function getRecommendedActivities(plan) {
  if (!plan.bestPlan) {
    return [...plan.remainingRegular, ...plan.remainingIrregular].slice(0, MAX_SCHEDULE_ROWS);
  }

  return [
    ...plan.remainingRegular.slice(0, plan.bestPlan.regularCount),
    ...plan.remainingIrregular.slice(0, plan.bestPlan.irregularCount),
  ].sort((a, b) => {
    const left = getScheduleStartTimestamp(a) ?? Number.MAX_SAFE_INTEGER;
    const right = getScheduleStartTimestamp(b) ?? Number.MAX_SAFE_INTEGER;

    return left - right;
  });
}

async function answerAttendancePlan(member, getSchedule) {
  const rawMemberType = getValue(member, '분류') || '분류 정보 없음';
  const memberType = normalizeMemberType(rawMemberType);
  const memberTypeLabel = ATTENDANCE_TYPE_LABELS[memberType] || rawMemberType;
  const targetRate = ATTENDANCE_TARGET_RATES[memberType];

  if (targetRate === undefined) {
    return `분류가 ${rawMemberType}입니다. 현재 기준은 활동 올드비(활동OB) 40%, 준회원/정회원 70%만 계산합니다.`;
  }

  const { currentPoints, irregularAttendanceCount } = getAttendanceScore(member);
  const targetPoints = Math.ceil(targetRate * ATTENDANCE_DENOMINATOR);
  const currentRate = parseRate(getValue(member, '출석률'));
  const currentRateText =
    currentRate === null ? getValue(member, '출석률') || '정보 없음' : formatPercent(currentRate);
  const schedule = await getSchedule();
  const upcomingActivities = selectUpcomingActivityRows(schedule);
  const plan = findAttendancePlan({
    currentPoints,
    irregularAttendanceCount,
    upcomingActivities,
    targetPoints,
  });
  const targetRateText = `${Math.round(targetRate * 100)}%`;
  const baseLines = [
    `현재 분류: ${rawMemberType}`,
    `현재 출석률: ${currentRateText}`,
    `충족 기준: ${targetRateText} 이상`,
    `현재 출석 기준: ${currentPoints}/${ATTENDANCE_DENOMINATOR}`,
    `남은 정기활동: ${plan.remainingRegular.length}회, 남은 비정기활동: ${plan.remainingIrregular.length}회`,
  ];

  if (plan.met) {
    return formatReadableSections([
      `${memberTypeLabel} 기준 ${targetRateText} 출석률을 충족했습니다.`,
      ...baseLines,
    ]);
  }

  const recommendedActivities = getRecommendedActivities(plan);
  const recommendedSection =
    recommendedActivities.length > 0
      ? `남은 활동 중 출석 가능 일정:\n${recommendedActivities.map(formatScheduleRow).join('\n')}`
      : '남은 활동 중 출석 가능 일정:\n현재 Schedule 기준으로 추천할 남은 정기/비정기활동이 없습니다.';

  if (!plan.bestPlan) {
    const maxIrregularPointGain =
      Math.trunc((irregularAttendanceCount + plan.remainingIrregular.length) / 2) -
      Math.trunc(irregularAttendanceCount / 2);
    const bestPossiblePoints = currentPoints + plan.remainingRegular.length + maxIrregularPointGain;
    const bestPossibleRateText = formatPercent(bestPossiblePoints / ATTENDANCE_DENOMINATOR);

    return formatReadableSections([
      `${memberTypeLabel} 기준 ${targetRateText} 출석률을 아직 충족하지 못했습니다.`,
      ...baseLines,
      `남은 활동을 모두 출석해도 최대 ${bestPossibleRateText}로 출석 기준을 만족할 수 없습니다. 출석과 관련한 사항을 운영진에게 문의해주시기 바랍니다.`,
      recommendedSection,
    ]);
  }

  return formatReadableSections([
    `${memberTypeLabel} 기준 ${targetRateText} 출석률을 아직 충족하지 못했습니다.`,
    ...baseLines,
    `최소 ${plan.bestPlan.totalAttendanceCount}회 더 출석해야 출석 기준을 충족할 수 있습니다.\n필요 조합: 정기활동 ${plan.bestPlan.regularCount}회, 비정기활동 ${plan.bestPlan.irregularCount}회`,
    recommendedSection,
    '계산 기준: 정기활동은 1회, 비정기활동은 출석 2회를 1회로 환산합니다.',
  ]);
}

async function answerAuthenticatedIntent(intent, member, authState, getRequests) {
  if (!member) {
    return getAuthRequiredReply(authState);
  }

  if (intent === SHEET_INTENTS.ATTENDANCE_RATE) {
    return answerMemberField(member, '출석률');
  }

  if (intent === SHEET_INTENTS.ABSENCE_USAGE) {
    return await answerAbsenceUsage(member, getRequests);
  }

  if (intent === SHEET_INTENTS.MEMBER_SUMMARY) {
    return answerMemberSummary(member);
  }

  return null;
}

export async function answerFromSheets({ intent, member, authState, getRequests, getSchedule }) {
  if (!intent) {
    return {
      handled: false,
      reply: null,
    };
  }

  if (intent === SHEET_INTENTS.SOURCE_INFO) {
    return {
      handled: true,
      reply: '네. 본인 출석 정보는 Members 시트, 일정은 Schedule 시트를 기준으로 처리합니다.',
    };
  }

  if (intent === SHEET_INTENTS.UPCOMING_SCHEDULE) {
    return {
      handled: true,
      reply: await answerUpcomingSchedule(getSchedule),
    };
  }

  if (intent === SHEET_INTENTS.ATTENDANCE_PLAN) {
    if (!member) {
      return {
        handled: true,
        reply: getAuthRequiredReply(authState),
      };
    }

    return {
      handled: true,
      reply: await answerAttendancePlan(member, getSchedule),
    };
  }

  const authenticatedReply = await answerAuthenticatedIntent(intent, member, authState, getRequests);

  if (authenticatedReply) {
    return {
      handled: true,
      reply: authenticatedReply,
    };
  }

  return {
    handled: false,
    reply: null,
  };
}
