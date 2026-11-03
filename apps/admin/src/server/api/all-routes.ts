/**
 * Imports every domain route module so the OpenAPI registry is complete.
 */
import "@/server/modules/identity/routes";
import "@/server/modules/crm/routes";
import "@/server/modules/catalog/routes";
import "@/server/modules/inventory/routes";
import "@/server/modules/rental/routes";
import "@/server/modules/events/routes";
import "@/server/modules/operations/routes";
import "@/server/modules/finance/routes";
import "@/server/modules/public/routes";
