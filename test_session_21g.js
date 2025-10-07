/**
 * Protocol Memory - Session 21g Test Suite
 * Username Management & Public Profile Fixes
 *
 * Run this in browser console after deployment to verify fixes
 * Usage: Copy and paste entire file into browser console while signed in
 */

async function testSession21g() {
    console.log('🧪 Starting Session 21g Test Suite...\n');

    // Initialize
    const app = window.ProtocolMemoryApp;
    const publicProfilesManager = app.publicProfilesManager;
    const profileManager = app.profileManager;
    const supabase = window.supabase;

    if (!app || !publicProfilesManager || !supabase) {
        console.error('❌ App not initialized. Please refresh and sign in.');
        return;
    }

    console.log('✅ App initialized\n');

    // Test 1: Username Clearing on Private Toggle
    console.log('═══════════════════════════════════════════════════════');
    console.log('Test 1: Username Clearing When Toggling Private');
    console.log('═══════════════════════════════════════════════════════\n');

    const currentProfile = profileManager.currentProfile;
    console.log('Current profile:', currentProfile.name, `(${currentProfile.id})`);

    // Check initial state
    const initialState = await supabase
        .from('profiles')
        .select('is_public, public_username')
        .eq('id', currentProfile.id)
        .single();

    console.log('Initial state:', initialState.data);

    // If profile is private, make it public first
    if (!initialState.data.is_public) {
        console.log('\n→ Making profile public with username "testuser21g"...');

        // Set username first
        const usernameResult = await publicProfilesManager.setPublicUsername(currentProfile.id, 'testuser21g');
        console.log('Username set result:', usernameResult);

        // Toggle to public
        const toggleResult = await publicProfilesManager.togglePublic(currentProfile.id, true);
        console.log('Toggle public result:', toggleResult);

        // Check state after making public
        const publicState = await supabase
            .from('profiles')
            .select('is_public, public_username')
            .eq('id', currentProfile.id)
            .single();

        console.log('After making public:', publicState.data);

        if (!publicState.data.is_public || publicState.data.public_username !== 'testuser21g') {
            console.error('❌ Failed to make profile public with username');
            return;
        }
        console.log('✅ Profile is now public with username');
    } else {
        console.log('✅ Profile already public');
    }

    // Now toggle to private and verify username is cleared
    console.log('\n→ Toggling profile to private (should clear username)...');
    const privateResult = await publicProfilesManager.togglePublic(currentProfile.id, false);
    console.log('Toggle private result:', privateResult);

    // Check state after making private
    const privateState = await supabase
        .from('profiles')
        .select('is_public, public_username')
        .eq('id', currentProfile.id)
        .single();

    console.log('After making private:', privateState.data);

    if (privateState.data.public_username === null) {
        console.log('✅ TEST 1 PASSED: Username cleared when toggling private\n');
    } else {
        console.error('❌ TEST 1 FAILED: Username not cleared:', privateState.data.public_username, '\n');
    }

    // Test 2: Username Availability Check (Only Public Profiles)
    console.log('═══════════════════════════════════════════════════════');
    console.log('Test 2: Username Availability (Ignores Private Profiles)');
    console.log('═══════════════════════════════════════════════════════\n');

    // First, manually set a username on the private profile (simulating old bug)
    console.log('→ Manually setting username on private profile (simulating bug)...');
    await supabase
        .from('profiles')
        .update({ public_username: 'private_test_user' })
        .eq('id', currentProfile.id);

    const privateWithUsername = await supabase
        .from('profiles')
        .select('is_public, public_username')
        .eq('id', currentProfile.id)
        .single();

    console.log('Private profile with username:', privateWithUsername.data);

    // Now check if username is available (should be TRUE because profile is private)
    console.log('\n→ Checking if username "private_test_user" is available...');
    const availabilityResult = await supabase
        .rpc('is_username_available', { username: 'private_test_user' });

    console.log('Availability result:', availabilityResult);

    if (availabilityResult.data === true) {
        console.log('✅ TEST 2 PASSED: Private profile usernames are ignored\n');
    } else {
        console.error('❌ TEST 2 FAILED: Username shows as taken even though profile is private\n');
    }

    // Clean up - clear the username we just set
    await supabase
        .from('profiles')
        .update({ public_username: null })
        .eq('id', currentProfile.id);

    // Test 3: Case-Insensitive Username Lookup
    console.log('═══════════════════════════════════════════════════════');
    console.log('Test 3: Case-Insensitive Public Profile Lookup');
    console.log('═══════════════════════════════════════════════════════\n');

    // Create a public profile with mixed-case username
    console.log('→ Creating public profile with username "TestUser21g"...');

    await publicProfilesManager.setPublicUsername(currentProfile.id, 'TestUser21g');
    await publicProfilesManager.togglePublic(currentProfile.id, true);

    console.log('→ Testing case-insensitive RPC lookups...\n');

    // Test lowercase
    const lowerResult = await supabase
        .rpc('get_public_profile_by_username', { username: 'testuser21g' });
    console.log('Lowercase "testuser21g":', lowerResult.data?.length > 0 ? '✅ Found' : '❌ Not found');

    // Test uppercase
    const upperResult = await supabase
        .rpc('get_public_profile_by_username', { username: 'TESTUSER21G' });
    console.log('Uppercase "TESTUSER21G":', upperResult.data?.length > 0 ? '✅ Found' : '❌ Not found');

    // Test mixed case
    const mixedResult = await supabase
        .rpc('get_public_profile_by_username', { username: 'TestUser21g' });
    console.log('Mixed case "TestUser21g":', mixedResult.data?.length > 0 ? '✅ Found' : '❌ Not found');

    if (lowerResult.data?.length > 0 && upperResult.data?.length > 0 && mixedResult.data?.length > 0) {
        console.log('\n✅ TEST 3 PASSED: Case-insensitive lookup works\n');
    } else {
        console.error('\n❌ TEST 3 FAILED: Case-sensitive lookup detected\n');
    }

    // Test 4: Edge Function Integration
    console.log('═══════════════════════════════════════════════════════');
    console.log('Test 4: Edge Function Public Profile API');
    console.log('═══════════════════════════════════════════════════════\n');

    console.log('→ Testing Edge Function with username "testuser21g"...');

    const edgeResponse = await fetch(
        'https://urfuxifxphtqsrkuoifn.supabase.co/functions/v1/public-profile/testuser21g',
        { headers: { 'apikey': supabase.supabaseKey } }
    );

    const edgeData = await edgeResponse.json();
    console.log('Edge Function response:', edgeResponse.status, edgeData);

    if (edgeResponse.status === 200 && edgeData.username) {
        console.log('✅ TEST 4 PASSED: Edge Function returns profile\n');
    } else {
        console.error('❌ TEST 4 FAILED: Edge Function returned', edgeResponse.status, '\n');
    }

    // Test 5: Empty public_fields Handling
    console.log('═══════════════════════════════════════════════════════');
    console.log('Test 5: Empty public_fields Handling');
    console.log('═══════════════════════════════════════════════════════\n');

    // Ensure public_fields is empty
    await supabase
        .from('profiles')
        .update({ public_fields: {} })
        .eq('id', currentProfile.id);

    console.log('→ Set public_fields to empty object {}');

    const emptyFieldsResult = await supabase
        .rpc('get_public_profile_by_username', { username: 'testuser21g' });

    console.log('RPC result with empty fields:', emptyFieldsResult.data);

    if (emptyFieldsResult.data?.length > 0) {
        console.log('✅ TEST 5 PASSED: Empty public_fields handled gracefully\n');
    } else {
        console.error('❌ TEST 5 FAILED: Empty public_fields broke lookup\n');
    }

    // Cleanup
    console.log('═══════════════════════════════════════════════════════');
    console.log('Cleanup');
    console.log('═══════════════════════════════════════════════════════\n');

    console.log('→ Making profile private and clearing username...');
    await publicProfilesManager.togglePublic(currentProfile.id, false);

    const finalState = await supabase
        .from('profiles')
        .select('is_public, public_username')
        .eq('id', currentProfile.id)
        .single();

    console.log('Final state:', finalState.data);
    console.log('✅ Cleanup complete\n');

    // Summary
    console.log('═══════════════════════════════════════════════════════');
    console.log('TEST SUITE COMPLETE');
    console.log('═══════════════════════════════════════════════════════\n');
    console.log('All tests completed. Review results above.');
    console.log('\nTo manually verify public profile viewer:');
    console.log('1. Make a profile public with a username');
    console.log('2. Visit: http://localhost:5173/public-profile.html?u=<username>');
    console.log('3. Or visit: https://protocolmemory.com/u/<username>');
}

// Auto-run the test suite
console.log('Session 21g Test Suite Loaded');
console.log('Run: testSession21g()');
console.log('Or just wait, running automatically in 2 seconds...\n');

setTimeout(testSession21g, 2000);
