import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const year = searchParams.get('year');

  // Validate year parameter
  if (!year) {
    return NextResponse.json(
      { error: 'Year parameter is required' },
      { status: 400 }
    );
  }

  // Validate year is within range
  const yearNum = parseInt(year);
  if (isNaN(yearNum) || yearNum < 2015 || yearNum > 2025) {
    return NextResponse.json(
      { error: 'Year must be between 2015 and 2025' },
      { status: 400 }
    );
  }

  try {
    // Construct file path
    const fileName = `kmeans_${year}_position_tiers.json`;
    const filePath = path.join(process.cwd(), 'demo_data', fileName);

    // Check if file exists
    if (!fs.existsSync(filePath)) {
      return NextResponse.json(
        { error: `Data for year ${year} not found` },
        { status: 404 }
      );
    }

    // Read and parse the JSON file
    const fileContents = fs.readFileSync(filePath, 'utf8');
    const data = JSON.parse(fileContents);

    // Return the data sorted by fantasy points (highest first)
    const sortedData = data.sort((a: any, b: any) => b.fantasy_points - a.fantasy_points);

    return NextResponse.json(sortedData);
  } catch (error) {
    console.error('Error reading historic data:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
