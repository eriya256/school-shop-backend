// models/index.js
// This file's purpose is to require all Mongoose models,
// ensuring they are registered with Mongoose before any routes are defined.
// This prevents population errors in complex schemas.

require('./User.model.js');
require('./School.model.js');
require('./ChildProfile.model.js');
require('./Guardianship.model.js');
require('./Token.model.js');
require('./Product.model.js');
require('./RequiredItem.model.js');
require('./Entitlement.model.js');
require('./MasterOrder.model.js');
require('./SubOrder.model.js');
require('./Settlement.model.js');
require('./Transaction.model.js');
require('./Expense.model.js');
require('./ParentProfile.model.js'); // <-- ADD THIS LINE
require('./Notification.model.js'); // <-- AND ADD THIS LINE
require('./FeeInvoice.model.js'); // <-- ADD THIS LINE