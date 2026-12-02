from unittest.mock import patch
from backend.farmbrain import assess_farm_question


def test_zone_selection_and_sensor_reliability():
    readings = [dict(zone='GH-01 · North', temperature=32, humidity=70, moisture=30,
                     ec=2, quality='valid', observed_at='2026-12-02T10:00:00Z', source='simulated'),
                dict(zone='GH-01 · South', temperature=25, humidity=60, moisture=55,
                     ec=2, quality='suspect', observed_at='2026-12-02T10:00:00Z', source='simulated')]
    with patch.dict('os.environ', {}, clear=True):
        reply = assess_farm_question('Check GH-01 South', readings)
        assert 'South' in reply['answer']
        assert 'suspect' in reply['answer']
        assert len(reply['evidence']) == 1
        assert 'North' not in reply['evidence'][0]
        assert 'suspect' in assess_farm_question('What needs attention?', readings)['answer']
        assert assess_farm_question('Check GH-01', readings)['evidence'] == []
        assert assess_farm_question('Check GH-99', readings)['evidence'] == []
