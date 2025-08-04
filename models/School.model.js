const mongoose = require('mongoose');
const { CURRENCIES, CURRICULUM_TYPES, GRADE_LEVELS } = require('../config/constants');

const SchoolSchema = new mongoose.Schema({
  // --- TIER 1: Must-Have ---
  name: {
    type: String,
    required: [true, 'School name is required'],
    trim: true,
    unique: true,
  },
  address: {
    type: String,
    required: [true, 'School address is required'],
  },
  city: {
    type: String,
    required: [true, 'City is required'],
  },
  country: {
    type: String,
    required: [true, 'Country is required'],
    default: 'Uganda',
  },
  mainContactEmail: {
    type: String,
    required: [true, 'A primary contact email is required.'],
    match: [/^\S+@\S+\.\S+$/, 'Please provide a valid email'],
  },
  mainContactPhone: {
    type: String,
    required: [true, 'A primary contact phone is required.'],
  },

  // --- NEW AND UPDATED FIELDS ---
  curriculumType: {
    type: String,
    enum: Object.values(CURRICULUM_TYPES),
    required: [true, 'Please specify the school\'s curriculum type.'],
  },
  availableGrades: {
    type: [String],
    default: [],
  },
  // -----------------------------

  currency: {
    type: String,
    enum: ['UGX', 'USD'],
    default: 'UGX',
    required: true,
  },
  isActive: {
    type: Boolean,
    default: true,
  },

  // --- TIER 2: Highly Recommended ---
  schoolType: {
    type: String,
    enum: ['Primary', 'Secondary', 'International', 'Nursery', 'Vocational'],
    default: 'Primary',
  },
  schoolLogoUrl: {
    type: String,
    default: '',
  },
  platformPlan: {
    type: String,
    enum: ['Free', 'Basic', 'Premium'],
    default: 'Free',
  },
  primaryAdmin: {
    type: mongoose.Schema.ObjectId,
    ref: 'User',
  },

  // --- COMPLIANCE DETAILS FOR UGANDA ---
  registrationNumber: {
    type: String,
    trim: true,
    default: '',
  },
  tinNumber: {
    type: String,
    trim: true,
    default: '',
  },

  // --- TIER 3: Future-Proofing ---
  timezone: {
    type: String,
    default: 'Africa/Kampala',
  },
  featureFlags: {
    allowsExternalVendors: {
      type: Boolean,
      default: false,
    },
    // Add more flags as needed
  },
}, { timestamps: true });

// --- ENHANCED PRE-SAVE HOOK ---
SchoolSchema.pre('save', function(next) {
  console.log('Pre-save hook triggered for school:', this.name);
  console.log('Curriculum type:', this.curriculumType);
  console.log('Is curriculumType modified?', this.isModified('curriculumType'));
  console.log('Current availableGrades length:', this.availableGrades ? this.availableGrades.length : 0);
  
  // Trigger grade assignment if:
  // 1. curriculumType is modified
  // 2. availableGrades is empty or undefined
  if (this.isModified('curriculumType') || !this.availableGrades || this.availableGrades.length === 0) {
    console.log('Setting grades for curriculum:', this.curriculumType);
    
    // Define grades directly in the hook to avoid import issues
    const gradeMap = {
      'UNEB': [
        'Baby Class', 'Middle Class', 'Top Class',
        'P.1', 'P.2', 'P.3', 'P.4', 'P.5', 'P.6', 'P.7',
        'S.1', 'S.2', 'S.3', 'S.4', 'S.5', 'S.6'
      ],
      'International-K12': [
        'Kindergarten', 'Grade 1', 'Grade 2', 'Grade 3', 'Grade 4', 'Grade 5',
        'Grade 6', 'Grade 7', 'Grade 8', 'Grade 9', 'Grade 10', 'Grade 11', 'Grade 12'
      ],
      'International-British': [
        'Year 1', 'Year 2', 'Year 3', 'Year 4', 'Year 5', 'Year 6',
        'Year 7', 'Year 8', 'Year 9', 'Year 10', 'Year 11', 'Year 12', 'Year 13'
      ],
      'Cambridge': [
        'IGCSE Year 10', 'IGCSE Year 11', 'AS-Level', 'A2-Level'
      ],
      'Kindergarten-Only': [
        'Baby Class', 'Middle Class', 'Top Class'
      ]
    };
    
    const grades = gradeMap[this.curriculumType];
    if (grades) {
      this.availableGrades = grades;
      console.log(`✅ Set ${grades.length} grades for ${this.curriculumType}:`, grades);
    } else {
      console.log(`❌ Unknown curriculum: ${this.curriculumType}, defaulting to UNEB`);
      this.availableGrades = gradeMap['UNEB'];
    }
  } else {
    console.log('No need to update grades - already set and curriculum not modified');
  }
  
  next();
});

const School = mongoose.models.School || mongoose.model('School', SchoolSchema);

module.exports = School;