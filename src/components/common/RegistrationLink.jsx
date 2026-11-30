import { Link } from "react-router-dom";
import { useRegistrationAllowed } from "../../hooks/useRegistrationAllowed.js";

/**
 * Renders a public registration link (or optional fallback element) strictly
 * when backend registration is verified OPEN (`allowed === true`).
 * Never renders `/register` targets when registration is CLOSED (`false`) or UNKNOWN (`null`).
 */
export const RegistrationLink = ({
  to = "/register",
  fallback = null,
  as: Component = Link,
  children,
  ...rest
}) => {
  const { allowed } = useRegistrationAllowed();

  if (!allowed) {
    return fallback;
  }

  return (
    <Component to={to} {...rest}>
      {children}
    </Component>
  );
};

export default RegistrationLink;
