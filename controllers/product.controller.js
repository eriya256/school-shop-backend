const mongoose = require('mongoose');
const Product = mongoose.model('Product');
const User = mongoose.model('User');
const School = mongoose.model('School');
const CustomError = require('../utils/CustomError');
const asyncHandler = require('../utils/asyncHandler');
const AuditLogService = require('../services/external/auditLog.service');
const NotificationService = require('../services/external/notification.service');

const checkProductOwnershipOrAdmin = async (req, product, next) => {
  if (
    req.user.role === 'PLATFORM_OWNER' ||
    req.user.role === 'SCHOOL_ADMIN'
  ) {
    return true;
  }

  if (product.vendor.toString() !== req.user.id) {
    AuditLogService.logEvent({
      type: 'SECURITY_ACCESS_VIOLATION',
      description: `User ${req.user.id} (role: ${req.user.role}) attempted unauthorized modification/deletion of product ${product._id}.`,
      userId: req.user.id,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      details: { action: req.method, resource: 'Product', productId: product._id }
    });
    next(new CustomError(`User ${req.user.id} is not authorized to modify this product.`, 403));
    return false;
  }

  return true;
};

const createProduct = asyncHandler(async (req, res, next) => {
  const { school, name, price, category } = req.body;

  req.body.vendor = req.body.vendor || req.user.id;
  const actorId = req.user.id;
  const ipAddress = req.ip;

  if (!school || !name || !price || !category) {
    return next(new CustomError('Missing required product fields: school, name, price, category.', 400));
  }

  if (price < 0 || (req.body.stock !== undefined && req.body.stock < 0)) {
    return next(new CustomError('Price and stock cannot be negative.', 400));
  }

  const vendorUser = await User.findById(req.body.vendor);
  if (!vendorUser || !['VENDOR_INTERNAL', 'VENDOR_EXTERNAL', 'PLATFORM_OWNER', 'SCHOOL_ADMIN'].includes(vendorUser.role)) {
    return next(new CustomError('Invalid user role for product vendor.', 403));
  }

  const associatedSchool = await School.findById(school);
  if (!associatedSchool || !associatedSchool.isActive) {
    return next(new CustomError(`School with ID ${school} not found or is inactive.`, 404));
  }

  try {
    const product = await Product.create(req.body);

    AuditLogService.logEvent({
      type: 'INFO_PRODUCT',
      description: `User ${actorId} created new product: ${name} (ID: ${product._id}).`,
      userId: actorId,
      schoolId: school,
      ipAddress,
      details: { productId: product._id, productName: name, category, price }
    });

    await NotificationService.sendNewProductNotification(
      actorId,
      associatedSchool.name,
      product.name,
      vendorUser.email,
      product.price,
      product.currency
    );

    return res.status(201).json({ success: true, data: product });
  } catch (error) {
    if (error.code === 11000) {
      return next(new CustomError(`Product with name '${name}' already exists for this school.`, 400));
    }

    AuditLogService.logEvent({
      type: 'ERROR_SYSTEM',
      description: `Failed to create product for user ${actorId}: ${error.message}.`,
      userId: actorId,
      schoolId: school,
      ipAddress,
      details: { error: error.message, stack: error.stack, reqBody: req.body }
    });

    return next(error);
  }
});

const getAllProducts = asyncHandler(async (req, res, next) => {
  const query = {};
  if (req.query.showArchived !== 'true') {
    query.isArchived = false;
    query.isActive = true;
  }

  // Enhanced filtering
  if (req.query.vendorId) query.vendor = req.query.vendorId;
  if (req.query.schoolId) query.school = req.query.schoolId;
  
  // Category filtering with array support
  if (req.query.category) {
    if (Array.isArray(req.query.category)) {
      query.category = { $in: req.query.category };
    } else {
      query.category = req.query.category;
    }
  }

  // Enhanced search with category-aware matching
  if (req.query.search) {
    const searchTerm = req.query.search.trim();
    const searchRegex = { $regex: searchTerm, $options: 'i' };
    
    query.$or = [
      { name: searchRegex },
      { description: searchRegex }
    ];

    // If search includes category-specific terms, boost those results
    if (req.query.preferredCategory) {
      query.category = req.query.preferredCategory;
    }
  }

  // Stock filtering
  if (req.query.inStock === 'true') {
    query.stock = { $gt: 0 };
  }

  // Price range filtering
  if (req.query.minPrice || req.query.maxPrice) {
    query.price = {};
    if (req.query.minPrice) query.price.$gte = parseFloat(req.query.minPrice);
    if (req.query.maxPrice) query.price.$lte = parseFloat(req.query.maxPrice);
  }

  const page = parseInt(req.query.page, 10) || 1;
  const limit = parseInt(req.query.limit, 10) || 100;
  const startIndex = (page - 1) * limit;
  
  // Enhanced sorting
  let sortCriteria = {};
  if (req.query.sortBy) {
    const sortField = req.query.sortBy;
    const sortOrder = req.query.sortOrder === 'desc' ? -1 : 1;
    sortCriteria[sortField] = sortOrder;
  } else {
    // Default sorting: in-stock first, then by name
    sortCriteria = { stock: -1, name: 1 };
  }

  const total = await Product.countDocuments(query);

  const products = await Product.find(query)
    .populate('vendor', 'firstName lastName email')
    .populate('school', 'name city')
    .sort(sortCriteria)
    .skip(startIndex)
    .limit(limit);

  // Add metadata for better client-side handling
  const categoryStats = await Product.aggregate([
    { $match: { ...query, category: { $exists: true } } },
    { $group: { _id: '$category', count: { $sum: 1 } } },
    { $sort: { count: -1 } }
  ]);

  return res.status(200).json({
    success: true,
    count: products.length,
    total: total,
    data: products,
    metadata: {
      categories: categoryStats,
      pagination: {
        currentPage: page,
        totalPages: Math.ceil(total / limit),
        hasNextPage: page < Math.ceil(total / limit),
        hasPrevPage: page > 1
      }
    }
  });
});

const getProductsByCategory = asyncHandler(async (req, res, next) => {
  const { category } = req.params;
  const { schoolId } = req.query;

  if (!schoolId) {
    return next(new CustomError('School ID is required', 400));
  }

  const query = {
    school: schoolId,
    category: category,
    isActive: true,
    isArchived: false,
    stock: { $gt: 0 }
  };

  const products = await Product.find(query)
    .populate('vendor', 'firstName lastName email')
    .populate('school', 'name city')
    .sort({ name: 1 });

  return res.status(200).json({
    success: true,
    count: products.length,
    data: products,
    category: category
  });
});

// ENHANCED: Smart product matching with strict category validation
const findMatchingProducts = asyncHandler(async (req, res, next) => {
  const { schoolId, requiredItems } = req.body;

  if (!schoolId || !requiredItems || !Array.isArray(requiredItems)) {
    return next(new CustomError('School ID and required items array are required', 400));
  }

  console.log(`🔄 Starting product matching for ${requiredItems.length} items in school ${schoolId}`);

  const allProducts = await Product.find({
    school: schoolId,
    isActive: true,
    isArchived: false
  })
  .populate('vendor', 'firstName lastName email')
  .populate('school', 'name city');

  console.log(`📦 Found ${allProducts.length} available products`);

  const matches = requiredItems.map(item => {
    const matchingProducts = findProductMatchesEnhanced(item, allProducts);
    return {
      requiredItem: item,
      matches: matchingProducts.slice(0, 3),
      hasExactMatch: matchingProducts.length > 0 && matchingProducts[0].matchScore >= 90,
      hasGoodMatch: matchingProducts.length > 0 && matchingProducts[0].matchScore >= 70,
      recommendManualSearch: matchingProducts.length === 0 || (matchingProducts.length > 0 && matchingProducts[0].matchScore < 50)
    };
  });

  const summary = {
    totalRequiredItems: requiredItems.length,
    itemsWithMatches: matches.filter(m => m.matches.length > 0).length,
    itemsWithExactMatches: matches.filter(m => m.hasExactMatch).length,
    itemsWithGoodMatches: matches.filter(m => m.hasGoodMatch).length,
    itemsNeedingManualSearch: matches.filter(m => m.recommendManualSearch).length
  };

  console.log(`📊 Matching Summary:`, summary);

  return res.status(200).json({
    success: true,
    data: matches,
    summary: summary
  });
});

// ENHANCED: Advanced matching algorithm with category validation
const findProductMatchesEnhanced = (requiredItem, products) => {
  const itemName = requiredItem.name.toLowerCase().trim();
  const itemCategory = requiredItem.category?.toLowerCase().trim() || '';
  const itemWords = itemName.split(/\s+/).filter(word => word.length > 2);

  console.log(`\n🔍 ENHANCED MATCHING for: "${requiredItem.name}" (Category: "${requiredItem.category}")`);

  // Define strict incompatible categories
  const strictIncompatibleCategories = new Map([
    ['uniform', ['food', 'meal', 'canteen', 'breakfast', 'lunch', 'dinner', 'snack', 'drink']],
    ['uniforms', ['food', 'meal', 'canteen', 'breakfast', 'lunch', 'dinner', 'snack', 'drink']],
    ['food', ['uniform', 'uniforms', 'book', 'stationery', 'bag', 'shoe']],
    ['meal', ['uniform', 'uniforms', 'book', 'stationery', 'bag', 'shoe']],
    ['canteen', ['uniform', 'uniforms', 'book', 'stationery', 'bag', 'shoe']],
    ['breakfast', ['uniform', 'uniforms', 'book', 'stationery', 'bag', 'shoe']],
    ['lunch', ['uniform', 'uniforms', 'book', 'stationery', 'bag', 'shoe']],
    ['dinner', ['uniform', 'uniforms', 'book', 'stationery', 'bag', 'shoe']],
    ['book', ['uniform', 'uniforms', 'food', 'meal', 'canteen']],
    ['stationery', ['uniform', 'uniforms', 'food', 'meal', 'canteen']],
    ['bag', ['food', 'meal', 'canteen', 'book']],
    ['shoe', ['food', 'meal', 'canteen', 'book']]
  ]);

  const productScores = products.map(product => {
    const productName = product.name.toLowerCase().trim();
    const productCategory = product.category.toLowerCase().trim();
    let score = 0;
    let reasoning = [];

    // Check for strict incompatibility
    const incompatibilityCheck = checkStrictIncompatibility(itemCategory, productCategory, itemName, productName, strictIncompatibleCategories);
    
    if (incompatibilityCheck.incompatible) {
      console.log(`   ❌ BLOCKED: "${product.name}" - ${incompatibilityCheck.reason}`);
      return { product, score: 0, reasoning: [incompatibilityCheck.reason] };
    }

    // Category matching (50 points max)
    if (itemCategory && productCategory) {
      if (productCategory === itemCategory) {
        score += 50;
        reasoning.push(`Exact category match: ${itemCategory}`);
      } else if (areCategoriesRelated(itemCategory, productCategory)) {
        score += 35;
        reasoning.push(`Related category match: ${itemCategory} ↔ ${productCategory}`);
      } else if (productCategory.includes(itemCategory) || itemCategory.includes(productCategory)) {
        score += 25;
        reasoning.push(`Partial category match`);
      }
    }

    // Name matching (35 points max)
    if (productName === itemName) {
      score += 35;
      reasoning.push('Exact name match');
    } else if (productName.includes(itemName)) {
      score += 25;
      reasoning.push('Product name contains required item');
    } else if (itemName.includes(productName)) {
      score += 20;
      reasoning.push('Required item contains product name');
    }

    // Word matching (15 points max) - only if categories are compatible
    if (score > 0) {
      const productWords = productName.split(/\s+/).filter(word => word.length > 2);
      const commonWords = itemWords.filter(word => 
        productWords.some(pWord => 
          (pWord.includes(word) || word.includes(pWord)) && 
          !isGenericWord(word)
        )
      );
      
      if (commonWords.length > 0) {
        const wordMatchRatio = commonWords.length / Math.max(itemWords.length, 1);
        const wordScore = Math.floor(wordMatchRatio * 15);
        score += wordScore;
        reasoning.push(`Word matches: ${commonWords.join(', ')} (${wordScore}pts)`);
      }
    }

    // Stock and price bonuses (5 points max)
    if (product.stock > 0) {
      score += 3;
      reasoning.push('In stock');
    }
    
    if (product.price < 50000) {
      score += 2;
      reasoning.push('Reasonable price');
    }

    if (score > 0) {
      console.log(`   ✅ MATCH: "${product.name}" - Score: ${score} - ${reasoning.join(', ')}`);
    }

    return { product, score, reasoning };
  });

  const filteredAndSorted = productScores
    .filter(item => item.score >= 25)
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return a.product.price - b.product.price;
    })
    .map(item => ({ 
      ...item.product.toObject(), 
      matchScore: item.score,
      matchReasoning: item.reasoning
    }));

  console.log(`   📊 FINAL: ${filteredAndSorted.length} matches found (threshold: 25+)`);
  
  return filteredAndSorted;
};

// Helper function to check strict incompatibility
const checkStrictIncompatibility = (itemCategory, productCategory, itemName, productName, incompatibleMap) => {
  // Check category-based incompatibility
  if (itemCategory && incompatibleMap.has(itemCategory)) {
    const incompatibleList = incompatibleMap.get(itemCategory);
    if (incompatibleList.some(incompatible => productCategory.includes(incompatible))) {
      return {
        incompatible: true,
        reason: `Category mismatch: ${itemCategory} cannot match ${productCategory}`
      };
    }
  }

  // Check name-based incompatibility
  const foodWords = ['breakfast', 'lunch', 'dinner', 'meal', 'food', 'canteen'];
  const uniformWords = ['uniform', 'shirt', 'trouser', 'shoe', 'sock'];
  
  const itemHasFood = foodWords.some(word => itemName.includes(word));
  const productHasFood = foodWords.some(word => productName.includes(word));
  const itemHasUniform = uniformWords.some(word => itemName.includes(word));
  const productHasUniform = uniformWords.some(word => productName.includes(word));

  if ((itemHasFood && productHasUniform) || (itemHasUniform && productHasFood)) {
    return {
      incompatible: true,
      reason: `Name-based incompatibility: food/uniform mismatch`
    };
  }

  return { incompatible: false };
};

// Helper function to check if categories are related
const areCategoriesRelated = (cat1, cat2) => {
  const relatedCategories = [
    ['uniform', 'uniforms', 'clothing', 'apparel'],
    ['book', 'books', 'textbook', 'stationery'],
    ['food', 'meal', 'canteen', 'breakfast', 'lunch'],
    ['bag', 'backpack', 'schoolbag'],
    ['shoe', 'shoes', 'footwear']
  ];

  return relatedCategories.some(group => 
    group.includes(cat1) && group.includes(cat2)
  );
};

// Helper function to identify generic words
const isGenericWord = (word) => {
  const genericWords = ['school', 'the', 'of', 'and', 'for', 'with', 'student', 'child', 'kids'];
  return genericWords.includes(word);
};

const getProduct = asyncHandler(async (req, res, next) => {
  const product = await Product.findById(req.params.id)
    .populate('vendor', 'firstName lastName email')
    .populate('school', 'name');

  if (!product || product.isArchived || !product.isActive) {
    return next(new CustomError(`Product not found or is inactive with id of ${req.params.id}`, 404));
  }

  return res.status(200).json({
    success: true,
    data: product,
  });
});

const updateProduct = asyncHandler(async (req, res, next) => {
  let product = await Product.findById(req.params.id)
    .populate('vendor', 'email')
    .populate('school', 'name');

  const actorId = req.user.id;
  const ipAddress = req.ip;

  if (!product || product.isArchived) {
    return next(new CustomError(`Product not found with id of ${req.params.id}`, 404));
  }

  const authorized = await checkProductOwnershipOrAdmin(req, product, next);
  if (!authorized) return;

  if (!['PLATFORM_OWNER', 'SCHOOL_ADMIN'].includes(req.user.role)) {
    if (req.body.vendor || req.body.school) {
      return next(new CustomError('Only administrators can change product vendor or school association.', 403));
    }
  }

  product = await Product.findByIdAndUpdate(req.params.id, req.body, {
    new: true,
    runValidators: true,
  });

  AuditLogService.logEvent({
    type: 'INFO_PRODUCT',
    description: `User ${actorId} updated product: ${product.name} (ID: ${product._id}).`,
    userId: actorId,
    schoolId: product.school,
    ipAddress,
    details: { productId: product._id, updates: req.body }
  });

  return res.status(200).json({
    success: true,
    data: product,
  });
});

const deleteProductSoft = asyncHandler(async (req, res, next) => {
  const product = await Product.findById(req.params.id)
    .populate('vendor', 'email')
    .populate('school', 'name');

  const actorId = req.user.id;
  const ipAddress = req.ip;

  if (!product || product.isArchived) {
    return next(new CustomError(`Product not found or already archived with id of ${req.params.id}`, 404));
  }

  const authorized = await checkProductOwnershipOrAdmin(req, product, next);
  if (!authorized) return;

  product.isArchived = true;
  product.isActive = false;
  await product.save({ validateBeforeSave: false });

  AuditLogService.logEvent({
    type: 'INFO_PRODUCT_ARCHIVE',
    description: `User ${actorId} archived product: ${product.name} (ID: ${product._id}).`,
    userId: actorId,
    schoolId: product.school,
    ipAddress,
    details: { productId: product._id }
  });

  return res.status(200).json({
    success: true,
    message: 'Product archived successfully.',
    data: {},
  });
});

const activateProduct = asyncHandler(async (req, res, next) => {
  const product = await Product.findById(req.params.id)
    .populate('vendor', 'email')
    .populate('school', 'name');

  const actorId = req.user.id;
  const ipAddress = req.ip;

  if (!product) {
    return next(new CustomError(`Product not found with id of ${req.params.id}`, 404));
  }

  const authorized = await checkProductOwnershipOrAdmin(req, product, next);
  if (!authorized) return;

  if (!product.isArchived) {
    return next(new CustomError('Product is not archived.', 400));
  }

  product.isArchived = false;
  product.isActive = true;
  await product.save({ validateBeforeSave: false });

  AuditLogService.logEvent({
    type: 'INFO_PRODUCT_ACTIVATE',
    description: `User ${actorId} activated product: ${product.name} (ID: ${product._id}).`,
    userId: actorId,
    schoolId: product.school,
    ipAddress,
    details: { productId: product._id }
  });

  await NotificationService.sendNewProductNotification(
    actorId,
    product.school.name,
    product.name,
    product.vendor.email,
    product.price,
    product.currency
  );

  return res.status(200).json({
    success: true,
    message: 'Product activated successfully.',
    data: product,
  });
});

module.exports = {
  createProduct,
  getAllProducts,
  getProduct,
  updateProduct,
  deleteProductSoft,
  activateProduct,
  getProductsByCategory,
  findMatchingProducts,
};