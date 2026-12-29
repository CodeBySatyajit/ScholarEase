export interface StudentUser {
  id: string;
  FirstName: string;
  LastName: string;
  Email: string;
  Mobile: number | null;
  profilePicture?: string | null;
  authMethod?: string;
}

export interface StudentEducation {
  class?: string;
  stream?: string;
  board?: string;
  institution?: string;
  passingYear?: string;
  percentage?: string;
  academicStatus?: string;
  category?: string;
  incomeRange?: string;
}

export interface StudentInfo {
  dateOfBirth?: string | null;
  gender?: string;
  educationLevel?: string;
  state?: string;
  city?: string;
  education?: StudentEducation;
  savedScholarships?: string[];
  applicationsSubmitted?: number;
  enableAIRecommendation?: boolean;
}

export interface ScholarshipRecord {
  _id: string;
  title: string;
  type: string;
  Amount: number;
  Deadline: string;
  Region?: string;
  Education?: string;
  ApplyLink?: string;
  About?: string;
  Eligibility?: string;
}
