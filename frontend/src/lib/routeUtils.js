export const getDefaultHomeRoute = (role) =>
  role === 'HR' ? '/admin/dashboard' : '/dashboard';

export const isSafeRedirectTarget = (locationLike) => {
  if (!locationLike) return false;
  const pathname =
    typeof locationLike === 'string' ? locationLike : locationLike.pathname;
  if (!pathname || !pathname.startsWith('/') || pathname.startsWith('//')) {
    return false;
  }
  const blocked = ['/login', '/signup', '/forbidden', '/forgot-password', '/reset-password'];
  return !blocked.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
};

export const formatLocationPath = (locationLike) => {
  if (!locationLike) return '';
  if (typeof locationLike === 'string') return locationLike;
  return `${locationLike.pathname || ''}${locationLike.search || ''}${locationLike.hash || ''}`;
};

const ROUTE_META_MAP = [
  { path: '/admin/dashboard', title: 'HR Dashboard', section: 'HR Portal' },
  { path: '/admin/employees', title: 'Employees', section: 'HR Portal' },
  { path: '/admin/attendance', title: 'Company Attendance', section: 'HR Portal' },
  { path: '/leave-requests', title: 'Leave Requests', section: 'HR Portal' },
  { path: '/payroll', title: 'Payroll', section: 'HR Portal' },
  { path: '/admin/reports', title: 'Reports', section: 'HR Portal' },
  { path: '/dashboard', title: 'Dashboard', section: 'Workspace' },
  { path: '/profile', title: 'My Profile', section: 'Workspace' },
  { path: '/attendance', title: 'Attendance', section: 'Workspace' },
  { path: '/leave', title: 'Leave', section: 'Workspace' },
  { path: '/salary', title: 'Salary & Payslips', section: 'Workspace' },
  { path: '/notifications', title: 'Notifications', section: 'Account' },
  { path: '/settings', title: 'Settings', section: 'Account' },
  { path: '/forbidden', title: 'Access Denied', section: 'Security' },
];

export const getRouteMeta = (pathname) => {
  const match = ROUTE_META_MAP.find((item) => pathname === item.path);
  if (match) return match;

  const segments = pathname.split('/').filter(Boolean);
  if (segments.length === 0) {
    return { title: 'Dashboard', section: 'Workspace' };
  }
  const last = segments[segments.length - 1];
  const label = last
    .split('-')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
  return {
    title: label,
    section: segments[0] === 'admin' ? 'HR Portal' : 'Workspace',
  };
};
