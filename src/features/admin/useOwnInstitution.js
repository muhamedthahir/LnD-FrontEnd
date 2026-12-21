import { useOutletContext } from 'react-router-dom';

export default function useOwnInstitution() {
  const { user } = useOutletContext() || {};
  return user?.role === 'college_admin' ? (user.college_name || '') : null;
}
