import { ErpUser, RoleTierName } from '../types/erp';
import { getUserTierNumber } from './erpEngine';
import { normalizeBloodGroup } from './employeeQr';
import {
  isEmailIdentifier,
  isValidLookupKeyFormat,
  normalizeLookupKey,
} from './authDirectory';

export interface AdminUserEditInput {
  employeeCode: string;
  fullName: string;
  loginId: string;
  email: string;
  phone: string;
  bloodGroup?: string;
  residentialAddress?: string;
  designation: string;
  department: string;
  roleTier: RoleTierName;
  roleTierNumber?: number;
  status: 'ACTIVE' | 'SUSPENDED';
  assignedPassword: string;
  basicSalary: number;
  hra: number;
  allowances: number;
  pfDeduction: number;
  professionalTax: number;
  bankName: string;
  bankAccountNo: string;
  ifscCode: string;
  avatarUrl?: string;
}

export type AdminUserEditValidationResult =
  | { ok: true; sanitized: AdminUserEditInput & { roleTierNumber: 1 | 2 | 3 | 4 | 5 } }
  | { ok: false; error: string };

const EMPLOYEE_CODE_REGEX = /^LUIT-EMP-[0-9]{3,6}$/;

/**
 * Pure validation and sanitization for Admin Chairman full-profile employee edits.
 * Enforces Firestore blueprint constraints and uniqueness across the LGIPL user directory.
 */
export function validateAdminUserEdit(
  targetUser: ErpUser,
  allUsers: ErpUser[],
  rawInput: AdminUserEditInput
): AdminUserEditValidationResult {
  const isMaster = targetUser.employeeCode === 'LUIT-EMP-001';

  const employeeCode = (isMaster ? 'LUIT-EMP-001' : rawInput.employeeCode)
    .trim()
    .toUpperCase();
  if (!EMPLOYEE_CODE_REGEX.test(employeeCode)) {
    return {
      ok: false,
      error: 'Employee Code must follow the format LUIT-EMP-XXX (e.g., LUIT-EMP-002).',
    };
  }

  const fullName = rawInput.fullName.trim();
  if (fullName.length < 2 || fullName.length > 120) {
    return { ok: false, error: 'Full Name must be between 2 and 120 characters.' };
  }

  const loginId = rawInput.loginId.trim();
  const normalizedLoginKey = normalizeLookupKey(loginId);
  if (loginId.length < 2 || loginId.length > 64 || !isValidLookupKeyFormat(normalizedLoginKey)) {
    return {
      ok: false,
      error: 'Login ID must be 2–64 characters and include at least 2 letters or numbers.',
    };
  }

  const email = rawInput.email.trim().toLowerCase();
  if (email.length < 5 || email.length > 120 || !isEmailIdentifier(email)) {
    return { ok: false, error: 'Please enter a valid Official Email address (e.g., name@luitglobal.com).' };
  }

  const designation = rawInput.designation.trim();
  if (designation.length < 2 || designation.length > 100) {
    return { ok: false, error: 'Official Designation must be between 2 and 100 characters.' };
  }

  const department = rawInput.department.trim().slice(0, 100);
  const phone = rawInput.phone.trim().slice(0, 32);
  const rawBloodGroup = (rawInput.bloodGroup ?? targetUser.bloodGroup ?? '').trim();
  const bloodGroup = normalizeBloodGroup(rawBloodGroup);
  if (rawBloodGroup && !bloodGroup) {
    return {
      ok: false,
      error: 'Blood Group must be a valid ABO/Rh group (A+, A-, B+, B-, AB+, AB-, O+, O-).',
    };
  }
  const residentialAddress = (
    rawInput.residentialAddress ?? targetUser.residentialAddress ?? ''
  )
    .trim()
    .slice(0, 300);

  const roleTier: RoleTierName = isMaster ? 'Admin Chairman' : rawInput.roleTier.trim();
  if (roleTier.length < 2 || roleTier.length > 60) {
    return {
      ok: false,
      error: 'Assigned Portal Role must be entered manually (2 to 60 characters).',
    };
  }

  const rawTierNum =
    rawInput.roleTierNumber !== undefined
      ? Number(rawInput.roleTierNumber)
      : getUserTierNumber(targetUser);
  if (!isMaster && (!Number.isInteger(rawTierNum) || rawTierNum < 1 || rawTierNum > 5)) {
    return {
      ok: false,
      error: 'Tier Level must be a whole number between 1 and 5.',
    };
  }
  const roleTierNumber: 1 | 2 | 3 | 4 | 5 = isMaster
    ? 5
    : (rawTierNum as 1 | 2 | 3 | 4 | 5);

  const status: 'ACTIVE' | 'SUSPENDED' = isMaster ? 'ACTIVE' : rawInput.status;
  if (status !== 'ACTIVE' && status !== 'SUSPENDED') {
    return { ok: false, error: 'Account status must be ACTIVE or SUSPENDED.' };
  }

  const assignedPassword = rawInput.assignedPassword.trim();
  if (assignedPassword.length > 0 && assignedPassword.length < 6) {
    return { ok: false, error: 'Assigned Password must be at least 6 characters long.' };
  }

  // Uniqueness checks against all OTHER users
  const others = allUsers.filter((u) => u.id !== targetUser.id);
  if (others.some((u) => u.employeeCode.toLowerCase() === employeeCode.toLowerCase())) {
    return { ok: false, error: `Employee Code "${employeeCode}" is already assigned to another user.` };
  }
  if (
    others.some(
      (u) =>
        u.loginId.toLowerCase() === loginId.toLowerCase() ||
        normalizeLookupKey(u.loginId) === normalizedLoginKey
    )
  ) {
    return { ok: false, error: `Login ID "${loginId}" conflicts with another employee's Login ID.` };
  }
  if (others.some((u) => u.email.toLowerCase() === email.toLowerCase())) {
    return { ok: false, error: `Official Email "${email}" is already assigned to another employee.` };
  }

  const clampNum = (v: number): number => {
    const n = Number(v);
    if (!Number.isFinite(n) || n < 0) return 0;
    return Math.round(n * 100) / 100;
  };

  return {
    ok: true,
    sanitized: {
      employeeCode,
      fullName,
      loginId,
      email,
      phone,
      bloodGroup,
      residentialAddress,
      designation,
      department,
      roleTier,
      roleTierNumber,
      status,
      assignedPassword: assignedPassword || targetUser.assignedPassword || '',
      basicSalary: clampNum(rawInput.basicSalary),
      hra: clampNum(rawInput.hra),
      allowances: clampNum(rawInput.allowances),
      pfDeduction: clampNum(rawInput.pfDeduction),
      professionalTax: clampNum(rawInput.professionalTax),
      bankName: rawInput.bankName.trim().slice(0, 120),
      bankAccountNo: rawInput.bankAccountNo.trim().slice(0, 40),
      ifscCode: rawInput.ifscCode.trim().toUpperCase().slice(0, 20),
      avatarUrl:
        rawInput.avatarUrl !== undefined
          ? rawInput.avatarUrl.trim().slice(0, 30000)
          : targetUser.avatarUrl,
    },
  };
}

/**
 * Computes net monthly salary from salary breakdown fields.
 */
export function computeNetMonthlySalary(fields: {
  basicSalary: number;
  hra: number;
  allowances: number;
  pfDeduction: number;
  professionalTax: number;
}): { gross: number; deductions: number; net: number } {
  const basic = Math.max(0, Number(fields.basicSalary) || 0);
  const hra = Math.max(0, Number(fields.hra) || 0);
  const allowances = Math.max(0, Number(fields.allowances) || 0);
  const pf = Math.max(0, Number(fields.pfDeduction) || 0);
  const pt = Math.max(0, Number(fields.professionalTax) || 0);
  const gross = basic + hra + allowances;
  const deductions = pf + pt;
  return {
    gross,
    deductions,
    net: Math.max(0, gross - deductions),
  };
}
